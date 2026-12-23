// Babylon half of the «Трафік» preview: every car is an arrow (ink casing + body) in ONE
// dynamic vertex-coloured mesh, the same unlit always-on-top ink as the blueprint overlays.
// Buffers are allocated once; a hidden layer neither simulates nor uploads anything.
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { inkMaterial } from './blueprint';
import { RENDER_GROUP, type HeightAt } from './paint-layers';
import { HIGHLIGHT, INK, PAPER, WARNING } from './plan-ink';
import type { RoadGraph } from './road-graph';
import type { Street } from './road-source';
import { glyphLength, TrafficPreview, type TrafficView } from './traffic-preview';

/** Above roads (−8), nodes (−7) and proxy houses (−6), under fences and drafts. */
export const TRAFFIC_ALPHA_INDEX = -4;
export const TRAFFIC_MESH_NAME = 'edit/traffic';
/** Arrows ride this far above the DEM, m. */
const LIFT_M = 0.8;
/** A new car grows to full size over this time, s. */
const FADE_IN_S = 0.4;
const MIN_FADE_SCALE = 0.15;
const VERTS_PER_CAR = 10;
const INDICES_PER_CAR = 18;
/** Arrow shape as fractions of the glyph length L: width, shoulder, casing margin. */
const WIDTH = 0.5;
const SHOULDER = 0.12;
const CASING = 0.14;
const CASING_ALPHA = 0.9;

/** [casing, body] per car tone: base, changed/new, isolated, just U-turned at a dead end. */
const TONES: readonly (readonly [string, string])[] = [
  [INK, PAPER],
  [INK, HIGHLIGHT],
  [INK, WARNING],
  [HIGHLIGHT, WARNING],
];

function rgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
const TONE_RGB = TONES.map(([c, b]) => [rgb(c), rgb(b)] as const);

/** Pentagon arrow, (along, across) in glyph lengths: rear left, rear right, shoulders, nose. */
function arrow(margin: number): readonly (readonly [number, number])[] {
  const w = WIDTH / 2 + margin;
  return [
    [-0.5 - margin, -w],
    [-0.5 - margin, w],
    [SHOULDER, w],
    [0.5 + margin * 1.6, 0],
    [SHOULDER, -w],
  ];
}
const SHAPE = [...arrow(CASING), ...arrow(0)];

export interface TrafficLayerOptions {
  maxCars?: number;
  densityPerKm?: number;
}

export interface TrafficNetworkInput {
  /** SessionStore.graph of exactly these roads; saves rebuilding it. */
  graph?: RoadGraph;
  /** Street ids drawn as changed (yellow); default every session way `r/…`. */
  changed?: Iterable<string>;
}

const NO_INPUT: TrafficNetworkInput = {};
interface NetworkCall {
  roads: readonly Street[];
  options: TrafficNetworkInput;
}

export class TrafficPreviewLayer {
  readonly sim: TrafficPreview;
  private mesh?: Mesh;
  private positions?: Float32Array;
  private colors?: Float32Array;
  private tones?: Uint8Array;
  private on = false;
  private wasActive = true;
  private pending?: NetworkCall;
  private shown?: NetworkCall;

  constructor(
    private readonly scene: Scene,
    private readonly heightAt: HeightAt,
    options: TrafficLayerOptions = {},
  ) {
    this.sim = new TrafficPreview(options.maxCars, options.densityPerKm);
  }

  get enabled(): boolean {
    return this.on;
  }

  setEnabled(on: boolean): void {
    this.on = on;
    this.mesh?.setEnabled(on);
  }

  /** Cheap to call every frame with store.roads: only a new array rebuilds, and only
   * while the layer is shown (a hidden layer keeps the last call for later). */
  setNetwork(roads: readonly Street[], options: TrafficNetworkInput = NO_INPUT): void {
    const last = this.pending ?? this.shown;
    if (last?.roads === roads && last.options.graph === options.graph) return;
    this.pending = { roads, options };
    if (this.on) this.flush();
  }

  /** One frame: real `dt` seconds, cars kept within `view` (camera target, visible radius). */
  update(dt: number, view: TrafficView): void {
    if (!this.on) return;
    this.flush();
    this.sim.update(dt, view);
    this.paint(glyphLength(view.radius));
  }

  dispose(): void {
    this.mesh?.dispose(false, true);
    this.mesh = undefined;
    this.pending = this.shown = undefined;
  }

  private flush(): void {
    const next = this.pending;
    if (!next) return;
    this.pending = undefined;
    this.shown = next;
    this.sim.setNetwork(next.roads, next.options);
  }

  private create(): Mesh {
    const n = this.sim.maxCars;
    this.positions = new Float32Array(n * VERTS_PER_CAR * 3);
    this.colors = new Float32Array(n * VERTS_PER_CAR * 4);
    this.tones = new Uint8Array(n).fill(255);
    const indices = new Uint32Array(n * INDICES_PER_CAR);
    for (let c = 0; c < n; c++)
      for (let part = 0; part < 2; part++)
        for (let t = 0; t < 3; t++) {
          const base = c * VERTS_PER_CAR + part * 5;
          const at = c * INDICES_PER_CAR + part * 9 + t * 3;
          indices[at] = base;
          indices[at + 1] = base + t + 1;
          indices[at + 2] = base + t + 2;
        }
    const mesh = new Mesh(TRAFFIC_MESH_NAME, this.scene);
    mesh.isPickable = false;
    mesh.applyFog = false;
    mesh.hasVertexAlpha = true;
    mesh.renderingGroupId = RENDER_GROUP;
    mesh.alphaIndex = TRAFFIC_ALPHA_INDEX;
    // Cars move every frame; skip bounds upkeep and frustum culling of the batch.
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.doNotSyncBoundingInfo = true;
    mesh.material = inkMaterial(this.scene, TRAFFIC_MESH_NAME);
    const data = new VertexData();
    data.positions = this.positions;
    data.colors = this.colors;
    data.indices = indices;
    data.applyToMesh(mesh, true);
    this.mesh = mesh;
    return mesh;
  }

  private paint(glyph: number): void {
    const mesh = this.mesh ?? this.create();
    const positions = this.positions!,
      colors = this.colors!,
      tones = this.tones!;
    let active = false,
      recolour = false;
    for (let c = 0; c < this.sim.cars.length; c++) {
      const car = this.sim.cars[c]!;
      const p = c * VERTS_PER_CAR * 3;
      if (!car.active) {
        // Collapsed to a point: no fragments, no index rewrite.
        positions.fill(0, p, p + VERTS_PER_CAR * 3);
        continue;
      }
      active = true;
      const size = glyph * Math.min(1, Math.max(MIN_FADE_SCALE, car.age / FADE_IN_S));
      const y = this.heightAt(car.x, car.z) + LIFT_M;
      for (let v = 0; v < VERTS_PER_CAR; v++) {
        const [along, across] = SHAPE[v]!;
        // Right of travel is (−hz, hx), matching traffic-preview.ts.
        positions[p + v * 3] = car.x + (car.hx * along - car.hz * across) * size;
        positions[p + v * 3 + 1] = y;
        positions[p + v * 3 + 2] = car.z + (car.hz * along + car.hx * across) * size;
      }
      if (tones[c] === car.tone) continue;
      tones[c] = car.tone;
      recolour = true;
      const [casing, body] = TONE_RGB[car.tone] ?? TONE_RGB[0]!;
      for (let v = 0; v < VERTS_PER_CAR; v++) {
        const k = (c * VERTS_PER_CAR + v) * 4;
        const [r, g, b] = v < 5 ? casing : body;
        colors[k] = r;
        colors[k + 1] = g;
        colors[k + 2] = b;
        colors[k + 3] = v < 5 ? CASING_ALPHA : 1;
      }
    }
    // An empty preview uploads once (to clear the last cars), then sits idle.
    if (active || this.wasActive) mesh.updateVerticesData(VertexBuffer.PositionKind, positions);
    if (recolour) mesh.updateVerticesData(VertexBuffer.ColorKind, colors);
    this.wasActive = active;
  }
}
