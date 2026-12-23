// Flat ground paint of the city editor: the colours, the paint layers (one mesh of polygons that is
// replaced in place) and the small shape helpers (selection band, front arrow, line systems).
import type { LinesMesh } from '@babylonjs/core/Meshes/linesMesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Constants } from '@babylonjs/core/Engines/constants';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Scene } from '@babylonjs/core/scene';
import { quadCentre, type Pt, type Quad } from './geometry';

export type HeightAt = (x: number, z: number) => number;

/** Outlines ride this far above the terrain so slopes do not swallow them. */
export const OUTLINE_LIFT_M = 0.6;
/** Drawn after the city, like the debug overlays. */
export const RENDER_GROUP = 1;

export const OUTLINE = new Color3(0.92, 0.95, 0.9);
export const ROAD = new Color3(1, 0.62, 0.15);
export const SELECTED = new Color3(1, 0.55, 0.05);
export const GHOST = new Color3(1, 0.72, 0.25);
export const GHOST_ALPHA = 0.55;

export const HOVER = new Color3(1, 1, 1);
export const HOVER_ALPHA = 0.22;
export const SELECTED_ALPHA = 0.5;
/** Width of the selection border band, metres. */
const BAND_M = 0.7;
/** How far the front arrow tip reaches beyond the outline, metres. */
const ARROW_M = 3.5;

/** Unlit, fog-free ground paint; one material per name for the life of the editor. */
function materialFor(
  scene: Scene,
  cache: Map<string, StandardMaterial>,
  name: string,
  colour: Color3,
  alpha: number,
): StandardMaterial {
  const cached = cache.get(name);
  if (cached) return cached;
  const material = new StandardMaterial(`${name}/mat`, scene);
  material.disableLighting = true;
  material.emissiveColor = colour;
  material.alpha = alpha;
  material.backFaceCulling = false;
  // The paint is an overlay: it must show over roofs and terrain alike, whatever the depth buffer
  // holds (the city tiles use their own depth range).
  material.disableDepthWrite = true;
  material.depthFunction = Constants.ALWAYS;
  cache.set(name, material);
  return material;
}

/**
 * One mesh of flat convex polygons on the ground (a fan per polygon). The geometry is replaced in
 * place: a layer that changes every pointer move must not re-create its mesh or material.
 */
export class PaintLayer {
  private mesh: Mesh | null = null;

  constructor(
    private readonly scene: Scene,
    private readonly name: string,
    private readonly colour: Color3,
    private readonly alpha: number,
    private readonly heightAt: HeightAt,
    private readonly cache: Map<string, StandardMaterial>,
  ) {}

  set(polys: readonly (readonly Pt[])[], lift = 0): void {
    if (polys.length === 0) {
      this.mesh?.setEnabled(false);
      return;
    }
    const positions: number[] = [];
    const indices: number[] = [];
    for (const poly of polys) {
      if (poly.length < 3) continue;
      const base = positions.length / 3;
      for (const [x, z] of poly) positions.push(x, this.heightAt(x, z) + OUTLINE_LIFT_M + lift, z);
      for (let k = 1; k + 1 < poly.length; k++) indices.push(base, base + k, base + k + 1);
    }
    const data = new VertexData();
    data.positions = positions;
    data.indices = indices;
    if (!this.mesh) {
      this.mesh = new Mesh(this.name, this.scene);
      this.mesh.isPickable = false;
      this.mesh.renderingGroupId = RENDER_GROUP;
      this.mesh.material = materialFor(this.scene, this.cache, this.name, this.colour, this.alpha);
    }
    data.applyToMesh(this.mesh);
    this.mesh.setEnabled(true);
  }

  dispose(): void {
    this.mesh?.dispose();
    this.mesh = null;
  }
}

/** The selection band: four trapezoids between the outline and its inward offset. */
export function band(quad: Quad, scale = 1): Pt[][] {
  const c = quadCentre(quad);
  const inner = quad.map(([x, z]) => {
    const dx = c[0] - x;
    const dz = c[1] - z;
    const length = Math.hypot(dx, dz) || 1;
    const reach = Math.min(BAND_M * scale, length * 0.45);
    return [x + (dx / length) * reach, z + (dz / length) * reach] as Pt;
  });
  return quad.map((_, k) => [quad[k]!, quad[(k + 1) % 4]!, inner[(k + 1) % 4]!, inner[k]!]);
}

/** Arrow on the first edge of the outline, pointing outwards (the "front" of the footprint). */
export function frontArrow(quad: Quad, scale = 1): Pt[] {
  const [a, b] = quad;
  const c = quadCentre(quad);
  if (!a || !b) return [];
  const ex = b[0] - a[0];
  const ez = b[1] - a[1];
  const length = Math.hypot(ex, ez) || 1;
  const ux = ex / length;
  const uz = ez / length;
  // Left normal of the edge; flipped when it points at the centre.
  let nx = -uz;
  let nz = ux;
  const mx = (a[0] + b[0]) / 2;
  const mz = (a[1] + b[1]) / 2;
  if (nx * (c[0] - mx) + nz * (c[1] - mz) > 0) {
    nx = -nx;
    nz = -nz;
  }
  const half = Math.min(2.2, length * 0.18);
  return [
    [mx + nx * ARROW_M * scale, mz + nz * ARROW_M * scale],
    [mx + ux * half - nx * 0.3, mz + uz * half - nz * 0.3],
    [mx - ux * half - nx * 0.3, mz - uz * half - nz * 0.3],
  ];
}

export function lines(
  scene: Scene,
  name: string,
  polylines: readonly (readonly Pt[])[],
  heightAt: HeightAt,
) {
  const mesh = MeshBuilder.CreateLineSystem(
    name,
    {
      lines: polylines.map(line =>
        line.map(([x, z]) => new Vector3(x, heightAt(x, z) + OUTLINE_LIFT_M, z)),
      ),
    },
    scene,
  ) as LinesMesh;
  mesh.isPickable = false;
  mesh.renderingGroupId = RENDER_GROUP;
  return mesh;
}

export const DANGER = new Color3(1, 0.1, 0.1);
export const DANGER_ALPHA = 0.6;
