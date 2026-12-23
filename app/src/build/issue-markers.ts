// «Проблеми» map layer: one pin per diagnosed issue, constant in CSS pixels, drawn over all
// geometry in a single draw call. Reads a stored Issue list (PlanState.diagnostics) and never
// rebuilds the network, touches selection or session, or listens to the DOM: the caller
// forwards clicks to `pick` and decides what a hit does.
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import type { Scene } from '@babylonjs/core/scene';
import type { Issue } from './issues';
import { layoutMarkers, type MarkerSpot } from './issue-markers-style';
import {
  HEAD_RADIUS_PX,
  HEAD_Y_R,
  QUAD_BOTTOM_R,
  QUAD_HALF_W_R,
  QUAD_TOP_R,
  issueMarkerMaterial,
} from './issue-markers-shader';
import { RENDER_GROUP, type HeightAt } from './paint-layers';

export const ISSUE_MARKERS_MESH_NAME = 'edit/issue-markers';
/** Anchor height above `heightAt`, metres. Pass a roof-aware sampler to pin onto roofs. */
export const ANCHOR_LIFT_M = 1;
/** Extra pick radius around a head, CSS pixels (fingers and 1-px misses). */
export const PICK_SLOP_PX = 4;
/** Pick distance from the stem and the anchor dot, CSS pixels. */
export const STEM_PICK_PX = 6;
/** Drawn after every other transparent overlay of the render group. */
const ALPHA_INDEX_TOP = 1_000_000;

export interface ClientRectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface IssueMarkerOptions {
  /** Head radius, CSS pixels. */
  radiusPx?: number;
  /** CSS rectangle of the canvas; defaults to the engine canvas' bounding rect. */
  clientRect?: () => ClientRectLike | null;
}

export interface IssueMarkerStats {
  enabled: boolean;
  /** Length of the last list given to setIssues. */
  issues: number;
  /** Pins currently in the mesh. */
  markers: number;
  /** Issues without a map position, duplicates of a pin and overflow. */
  skipped: number;
  /** Mesh rebuilds so far (each is one vertex upload). */
  rebuilds: number;
  /** 1 while pins are visible, 0 otherwise. */
  drawCalls: number;
}

export class IssueMarkers {
  private issues: readonly Issue[] = [];
  private spots: MarkerSpot[] = [];
  /** World anchors of `spots`, xyz. */
  private anchors = new Float32Array(0);
  private dirty = false;
  private enabled = false;
  private skipped = 0;
  private rebuilds = 0;
  private mesh?: Mesh;
  private material?: ShaderMaterial;
  private readonly radiusPx: number;
  private readonly viewProjection = new Matrix();

  constructor(
    private readonly scene: Scene,
    private readonly heightAt: HeightAt,
    private readonly options: IssueMarkerOptions = {},
  ) {
    this.radiusPx = options.radiusPx ?? HEAD_RADIUS_PX;
  }

  /** Stores the list; the mesh is rebuilt now only when visible. Same array: no work. */
  setIssues(issues: readonly Issue[]): void {
    if (issues === this.issues) return;
    this.issues = issues;
    this.dirty = true;
    this.update();
  }

  setEnabled(on: boolean): void {
    if (on === this.enabled) return;
    this.enabled = on;
    if (on) this.update();
    else this.mesh?.setEnabled(false);
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  /** Re-samples anchor heights on the next update (terrain or roofs arrived later). */
  invalidate(): void {
    this.dirty = true;
    this.update();
  }

  /** Applies pending changes when visible; otherwise a no-op. Never needed per frame. */
  update(): void {
    if (!this.enabled || !this.dirty) return;
    this.dirty = false;
    this.rebuild();
  }

  /**
   * The issue under a DOM point (`PointerEvent.clientX/Y`), or null. Heads are tested top pin
   * first; a stem or anchor dot counts when no head is hit. Uses the CSS canvas rectangle, so
   * DPR and the render scale of `low` do not matter. Assumes a full-canvas camera viewport.
   */
  pick(clientX: number, clientY: number): Issue | null {
    if (!this.enabled || this.spots.length === 0) return null;
    const camera = this.scene.activeCamera;
    const rect = this.rect();
    if (!camera || !rect || rect.width <= 0 || rect.height <= 0) return null;
    // Fresh view x projection: the camera's cached matrix lags until the next render.
    camera.getViewMatrix().multiplyToRef(camera.getProjectionMatrix(), this.viewProjection);
    const m = this.viewProjection.m;
    const r = this.radiusPx;
    const headHit = (r + PICK_SLOP_PX) ** 2;
    let stemBest: MarkerSpot | null = null;
    let stemDist = STEM_PICK_PX;
    for (let i = this.spots.length - 1; i >= 0; i--) {
      const x = this.anchors[3 * i]!,
        y = this.anchors[3 * i + 1]!,
        z = this.anchors[3 * i + 2]!;
      const w = m[3]! * x + m[7]! * y + m[11]! * z + m[15]!;
      if (w <= 0) continue;
      const ndcX = (m[0]! * x + m[4]! * y + m[8]! * z + m[12]!) / w;
      const ndcY = (m[1]! * x + m[5]! * y + m[9]! * z + m[13]!) / w;
      const ax = rect.left + ((ndcX + 1) / 2) * rect.width;
      const ay = rect.top + ((1 - ndcY) / 2) * rect.height;
      const spot = this.spots[i]!;
      const hx = ax + spot.fan * r,
        hy = ay - HEAD_Y_R * r;
      if ((clientX - hx) ** 2 + (clientY - hy) ** 2 <= headHit) return spot.issue;
      const d = segmentDistance(clientX, clientY, ax, ay, hx, hy);
      if (d < stemDist) {
        stemDist = d;
        stemBest = spot;
      }
    }
    return stemBest?.issue ?? null;
  }

  get stats(): IssueMarkerStats {
    const visible = this.enabled && this.spots.length > 0;
    return {
      enabled: this.enabled,
      issues: this.issues.length,
      markers: this.spots.length,
      skipped: this.skipped,
      rebuilds: this.rebuilds,
      drawCalls: visible ? 1 : 0,
    };
  }

  dispose(): void {
    this.mesh?.dispose(false, false);
    this.material?.dispose(true, true);
    this.mesh = this.material = undefined;
    this.spots = [];
    this.anchors = new Float32Array(0);
    this.issues = [];
    this.enabled = false;
    this.dirty = false;
  }

  private rect(): ClientRectLike | null {
    if (this.options.clientRect) return this.options.clientRect();
    return this.scene.getEngine().getRenderingCanvas()?.getBoundingClientRect() ?? null;
  }

  private rebuild(): void {
    const { spots, skipped } = layoutMarkers(this.issues);
    this.spots = spots;
    this.skipped = skipped;
    this.anchors = new Float32Array(3 * spots.length);
    if (spots.length === 0) {
      this.mesh?.setEnabled(false);
      return;
    }
    this.rebuilds++;
    const n = spots.length;
    const positions = new Float32Array(12 * n);
    const uvs = new Float32Array(8 * n);
    const uv2s = new Float32Array(8 * n);
    const colors = new Float32Array(16 * n);
    const indices = new Uint16Array(6 * n);
    spots.forEach((s, i) => {
      const y = this.heightAt(s.x, s.z) + ANCHOR_LIFT_M;
      this.anchors.set([s.x, y, s.z], 3 * i);
      const left = Math.min(0, s.fan) - QUAD_HALF_W_R,
        right = Math.max(0, s.fan) + QUAD_HALF_W_R;
      const corners = [
        left,
        QUAD_BOTTOM_R,
        right,
        QUAD_BOTTOM_R,
        right,
        QUAD_TOP_R,
        left,
        QUAD_TOP_R,
      ];
      for (let k = 0; k < 4; k++) {
        const v = 4 * i + k;
        positions.set([s.x, y, s.z], 3 * v);
        uvs.set([corners[2 * k]!, corners[2 * k + 1]!], 2 * v);
        uv2s.set([s.style.shape, s.fan], 2 * v);
        colors.set([...s.style.fill, 1], 4 * v);
      }
      indices.set([4 * i, 4 * i + 1, 4 * i + 2, 4 * i, 4 * i + 2, 4 * i + 3], 6 * i);
    });
    const data = new VertexData();
    data.positions = positions;
    data.uvs = uvs;
    data.uvs2 = uv2s;
    data.colors = colors;
    data.indices = indices;
    const mesh = (this.mesh ??= this.createMesh());
    data.applyToMesh(mesh, false);
    mesh.setEnabled(true);
  }

  private createMesh(): Mesh {
    const mesh = new Mesh(ISSUE_MARKERS_MESH_NAME, this.scene);
    mesh.isPickable = false;
    mesh.applyFog = false;
    mesh.renderingGroupId = RENDER_GROUP;
    mesh.alphaIndex = ALPHA_INDEX_TOP;
    // Vertices move in clip space: world bounds would cull pins near the screen edge.
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.doNotSyncBoundingInfo = true;
    this.material = issueMarkerMaterial(
      this.scene,
      `${ISSUE_MARKERS_MESH_NAME}/material`,
      this.radiusPx,
    );
    mesh.material = this.material;
    return mesh;
  }
}

function segmentDistance(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax,
    dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
