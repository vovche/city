// Ground beyond the edge of a bounded world. The Okhtyrka terrain stops at ±4.6 km; from the air
// near the border the world ended at a cliff into the sky. A skirt of rings carries the border
// heights and colours outwards until the scene fog (4.5–18 km) hides it.
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import type { Scene } from '@babylonjs/core/scene';

/** `horizon` block of world.json: the terrain along the border, written by the exporter. */
export interface HorizonEdge {
  halfX: number;
  halfZ: number;
  /** points a side; `edge` holds `4 * steps` heights */
  steps: number;
  /** metres: the north edge west to east, then the east, south and west edges in turn */
  edge: readonly number[];
  /** linear RGB next to every height, when the exporter measured it */
  colour?: readonly (readonly number[])[];
}

/** Distance of every ring beyond the border (m). */
export const HORIZON_RING_M = [0, 60, 200, 500, 1100, 2200, 4000, 6500, 9500, 13000] as const;
/** The skirt starts this far below the terrain, so it never pokes through the border cells (m). */
const EDGE_DROP_M = 4;
/** Distance over which the border heights relax into one plain (m). */
const BLEND_M = 9000;
/** Height of the far hills (m); they are flat at the border. */
const HILL_M = 45;
/** sRGB fallback ground colour for a world that exports heights but no colours. */
const GROUND_SRGB = '#45563A';

function isTriple(value: unknown): value is readonly [number, number, number] {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every(c => typeof c === 'number' && Number.isFinite(c))
  );
}

/** The `horizon` block when it is well formed, else null: the world then simply ends as before. */
export function readHorizon(value: unknown): HorizonEdge | null {
  if (typeof value !== 'object' || value === null) return null;
  const { halfX, halfZ, steps, edge, colour } = value as Partial<HorizonEdge>;
  if (!(halfX! > 0) || !(halfZ! > 0) || !Number.isInteger(steps) || steps! < 1) return null;
  if (!Array.isArray(edge) || edge.length !== 4 * steps!) return null;
  if (!edge.every(h => typeof h === 'number' && Number.isFinite(h))) return null;
  const plain = { halfX: halfX!, halfZ: halfZ!, steps: steps!, edge };
  if (colour === undefined) return plain;
  if (!Array.isArray(colour) || colour.length !== 4 * steps! || !colour.every(isTriple))
    return null;
  return { ...plain, colour };
}

/** Point `t` (0..4, one unit a side) of the square of half sizes `hx`, `hz`. */
export function perimeterPoint(hx: number, hz: number, t: number): readonly [number, number] {
  const side = Math.floor(t);
  const f = t - side;
  if (side === 0) return [-hx + 2 * hx * f, -hz];
  if (side === 1) return [hx, -hz + 2 * hz * f];
  if (side === 2) return [hx - 2 * hx * f, hz];
  return [-hx, hz - 2 * hz * f];
}

/** sRGB encoding of a linear channel, for vertex colours Babylon treats as sRGB. */
export function linearToSrgb(c: number): number {
  return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

/** How far a ring `distance` metres out has left its border behind: 0 at the border, 1 far out. */
function blendAt(distance: number): number {
  const t = Math.min(1, distance / BLEND_M);
  return t * t * (3 - 2 * t);
}

/** Positions, RGBA colours and indices of the skirt: one ring per distance, `4 * steps` points each. */
export function horizonVertexData(
  edge: HorizonEdge,
  rings: readonly number[] = HORIZON_RING_M,
): { positions: Float32Array; colours: Float32Array; indices: Uint32Array } {
  const perRing = 4 * edge.steps;
  const mean = (values: readonly number[]): number =>
    values.reduce((sum, v) => sum + v, 0) / values.length;
  const farHeight = mean(edge.edge);
  const fallback = Color3.FromHexString(GROUND_SRGB).toLinearSpace().asArray();
  const farColour: readonly number[] = edge.colour
    ? [0, 1, 2].map(c => mean(edge.colour!.map(rgb => rgb[c]!)))
    : fallback;
  const positions = new Float32Array(rings.length * perRing * 3);
  const colours = new Float32Array(rings.length * perRing * 4);
  rings.forEach((distance, r) => {
    const blend = blendAt(distance);
    for (let k = 0; k < perRing; k++) {
      const [x, z] = perimeterPoint(edge.halfX + distance, edge.halfZ + distance, k / edge.steps);
      const hill =
        HILL_M * blend * (0.6 * Math.sin(k * 0.23 + r * 0.9) + 0.4 * Math.cos(k * 0.11 - r * 0.5));
      positions.set(
        [x, (edge.edge[k]! - EDGE_DROP_M) * (1 - blend) + farHeight * blend + hill, z],
        (r * perRing + k) * 3,
      );
      for (let c = 0; c < 3; c++) {
        const linear =
          (edge.colour?.[k]?.[c] ?? fallback[c]!) * (1 - blend) + farColour[c]! * blend;
        colours[(r * perRing + k) * 4 + c] = linearToSrgb(linear);
      }
      colours[(r * perRing + k) * 4 + 3] = 1;
    }
  });
  const indices = new Uint32Array((rings.length - 1) * perRing * 6);
  let i = 0;
  for (let r = 0; r < rings.length - 1; r++) {
    for (let k = 0; k < perRing; k++) {
      const next = (k + 1) % perRing;
      const a = r * perRing + k;
      const b = r * perRing + next;
      const c = (r + 1) * perRing + next;
      const d = (r + 1) * perRing + k;
      indices.set([a, b, c, a, c, d], i);
      i += 6;
    }
  }
  return { positions, colours, indices };
}

/** The skirt as one frozen, unpickable mesh, lit and fogged like the ground it continues. */
export function createHorizon(scene: Scene, edge: HorizonEdge): Mesh {
  const { positions, colours, indices } = horizonVertexData(edge);
  const mesh = new Mesh('horizon', scene);
  mesh.setVerticesData(VertexBuffer.PositionKind, positions);
  mesh.setVerticesData(
    VertexBuffer.NormalKind,
    new Float32Array(positions.length).map((_, i) => (i % 3 === 1 ? 1 : 0)),
  );
  mesh.setVerticesData(VertexBuffer.ColorKind, colours);
  mesh.setIndices(indices);
  // the ground's own material class, so the skirt takes the same light and fog as the terrain
  const material = new PBRMaterial('horizon', scene);
  material.albedoColor = Color3.White(); // the ground colours come from the vertices
  material.metallic = 0;
  material.roughness = 1;
  material.backFaceCulling = false;
  mesh.material = material;
  mesh.isPickable = false;
  mesh.doNotSyncBoundingInfo = true;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.freezeWorldMatrix();
  return mesh;
}
