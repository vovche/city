// Geometry repairs of a decoded city tile, made in place inside the tile worker before anything
// is planned from it. No vertex or index is added, so batches, surfaces and draw calls stay the
// same.
//
//  - The exporter winds the wall ring of a tall block by its map outline (add_tiled_wall in
//    map/generator), so about half of the brick and panel blocks are inside out: the near walls
//    are culled, and windows and balconies hang in front of the sky. Those shells are turned.
//    Their windows were set out along the same wrong normal, so they lie behind the wall: the
//    turned wall steps back and they stand proud of it again.
//  - Domes come with one normal per facet. Their facets get one smooth normal per corner.
import type { TilePart } from './tile-binary';

/** The fields of a mesh part a repair reads; values: translation x, y, z, scale x, y, z. */
export type RepairPart = Pick<TilePart, 'material' | 'positions' | 'normals'> & {
  indices: Uint16Array | Uint32Array;
  values: ArrayLike<number>;
};
type Indices = RepairPart['indices'];

const BLOCK_WALLS = /^(kit_atlas|(brick_(red|white)|panel_gray)_tex(_[bc])?)$/;
const DOMES = /^(church_gold|landmark_roof)$/;
/** Corners closer than this are the same corner, m. */
const WELD_M = 0.02;
/** A shell flatter than this has no inside, m³. */
const MIN_SHELL_M3 = 1;
/** How far a turned wall steps back, m: windows lie 0.06 to 0.10 m behind it. */
const RECESS_M = 0.14;
/** Walls closer than this in direction are one plane: cos 8°. */
const SAME_PLANE_COS = 0.99;
/** Facets meeting at a sharper angle keep their edge (crosses, cornices): cos 56°. */
const SMOOTH_MIN_COS = 0.56;
/** A smooth body has at least this many facets; hip roofs and boxes have fewer. */
const MIN_DOME_TRIANGLES = 24;

interface Shell {
  /** Offsets of its triangles in the index list. */
  triangles: number[];
}

interface Mesh {
  /** World positions, three per vertex. */
  points: Float64Array;
  /** Welded corner of every vertex. */
  corner: Int32Array;
  shells: Shell[];
}

const stride = (part: RepairPart) => (part.positions instanceof Int16Array ? 4 : 3);
const normalStride = (part: RepairPart) => (part.normals instanceof Int8Array ? 4 : 3);

/** Groups the triangles of a part into bodies whose corners touch. */
function shellsOf(part: RepairPart): Mesh {
  const { positions, indices, values } = part;
  const step = stride(part);
  const unit = step === 4 ? 1 / 32767 : 1;
  const count = positions.length / step;
  const points = new Float64Array(count * 3);
  const corner = new Int32Array(count);
  const known = new Map<string, number>();
  for (let i = 0; i < count; i++) {
    let key = '';
    for (let axis = 0; axis < 3; axis++) {
      const at = positions[i * step + axis]! * unit * values[3 + axis]! + values[axis]!;
      points[i * 3 + axis] = at;
      key += Math.round(at / WELD_M) + ',';
    }
    const first = known.get(key);
    if (first === undefined) known.set(key, i);
    corner[i] = first ?? i;
  }
  const parent = Int32Array.from({ length: count }, (_, i) => i);
  const root = (i: number) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!;
    return i;
  };
  for (let i = 0; i < indices.length; i += 3) {
    const a = root(corner[indices[i]!]!);
    parent[root(corner[indices[i + 1]!]!)] = a;
    parent[root(corner[indices[i + 2]!]!)] = a;
  }
  const shells = new Map<number, Shell>();
  for (let i = 0; i < indices.length; i += 3) {
    const id = root(corner[indices[i]!]!);
    const shell = shells.get(id);
    if (shell) shell.triangles.push(i);
    else shells.set(id, { triangles: [i] });
  }
  return { points, corner, shells: [...shells.values()] };
}

/** Twice the area times the unit normal of the triangle at index offset `at`. */
function facet(points: Float64Array, indices: Indices, at: number, out: Float64Array) {
  const a = indices[at]! * 3,
    b = indices[at + 1]! * 3,
    c = indices[at + 2]! * 3;
  const ux = points[b]! - points[a]!,
    uy = points[b + 1]! - points[a + 1]!,
    uz = points[b + 2]! - points[a + 2]!;
  const vx = points[c]! - points[a]!,
    vy = points[c + 1]! - points[a + 1]!,
    vz = points[c + 2]! - points[a + 2]!;
  out[0] = uy * vz - uz * vy;
  out[1] = uz * vx - ux * vz;
  out[2] = ux * vy - uy * vx;
}

const scratch = new Float64Array(3);

/** Volume enclosed by a shell seen from its middle; negative when its faces look inwards. */
function signedVolume({ points }: Mesh, indices: Indices, { triangles }: Shell): number {
  let x = 0,
    y = 0,
    z = 0;
  for (const at of triangles)
    for (let k = 0; k < 3; k++) {
      const p = indices[at + k]! * 3;
      x += points[p]!;
      y += points[p + 1]!;
      z += points[p + 2]!;
    }
  const n = triangles.length * 3;
  let volume = 0;
  for (const at of triangles) {
    facet(points, indices, at, scratch);
    const p = indices[at]! * 3;
    volume +=
      (points[p]! - x / n) * scratch[0]! +
      (points[p + 1]! - y / n) * scratch[1]! +
      (points[p + 2]! - z / n) * scratch[2]!;
  }
  return volume / 6;
}

/** Moves the walls of a shell inwards by a constant distance, keeping its corners closed. */
function recess(mesh: Mesh, part: RepairPart, { triangles }: Shell): void {
  const { points, corner } = mesh;
  const { positions, indices, values } = part;
  const planes = new Map<number, [number, number][]>();
  const vertices = new Set<number>();
  for (const at of triangles) {
    facet(points, indices, at, scratch);
    const length = Math.hypot(scratch[0]!, scratch[2]!);
    if (!length) continue;
    const x = scratch[0]! / length,
      z = scratch[2]! / length;
    for (let k = 0; k < 3; k++) {
      const v = indices[at + k]!;
      vertices.add(v);
      const known = planes.get(corner[v]!);
      if (!known) planes.set(corner[v]!, [[x, z]]);
      else if (!known.some(([a, b]) => a * x + b * z > SAME_PLANE_COS)) known.push([x, z]);
    }
  }
  const step = stride(part);
  const unit = step === 4 ? 1 / 32767 : 1;
  for (const v of vertices) {
    const [a, b] = planes.get(corner[v]!)!;
    // Mitre of the two walls that meet here; a straight wall has one.
    const share = b ? 1 / Math.max(0.3, 1 + a![0] * b[0] + a![1] * b[1]) : 1;
    const dx = b ? (a![0] + b[0]) * share : a![0],
      dz = b ? (a![1] + b[1]) * share : a![1];
    for (const [axis, by] of [
      [0, dx],
      [2, dz],
    ] as const) {
      const moved = positions[v * step + axis]! - (by * RECESS_M) / (unit * values[3 + axis]!);
      // Walls at the rim of the box of their tile have no numbers left: without the clamp they wrap
      // round to the opposite rim, half a kilometre away.
      positions[v * step + axis] = step === 4 ? Math.max(-32767, Math.min(32767, moved)) : moved;
    }
  }
}

/** Turns the shells that are inside out; returns how many. */
export function turnInvertedWalls(part: RepairPart): number {
  const mesh = shellsOf(part);
  const { indices, normals } = part;
  const step = normalStride(part);
  let turned = 0;
  for (const shell of mesh.shells) {
    if (signedVolume(mesh, indices, shell) > -MIN_SHELL_M3) continue;
    turned++;
    const vertices = new Set<number>();
    for (const at of shell.triangles) {
      for (let k = 0; k < 3; k++) vertices.add(indices[at + k]!);
      const b = indices[at + 1]!;
      indices[at + 1] = indices[at + 2]!;
      indices[at + 2] = b;
    }
    for (const v of vertices)
      for (let axis = 0; axis < 3; axis++) normals[v * step + axis] = -normals[v * step + axis]!;
    recess(mesh, part, shell);
  }
  return turned;
}

/** Rounds the bodies of a part: corners average the facets that meet there at a flat angle. */
export function smoothDomes(part: RepairPart): void {
  const { points, corner, shells } = shellsOf(part);
  const { indices, normals } = part;
  const step = normalStride(part);
  const unit = step === 4 ? 127 : 1;
  for (const { triangles } of shells) {
    if (triangles.length < MIN_DOME_TRIANGLES) continue;
    const around = new Map<number, number[]>();
    const facets = new Float64Array(triangles.length * 3);
    for (const [t, at] of triangles.entries()) {
      facet(points, indices, at, scratch);
      facets.set(scratch, t * 3);
      for (let k = 0; k < 3; k++) {
        const c = corner[indices[at + k]!]!;
        const list = around.get(c);
        if (list) list.push(t);
        else around.set(c, [t]);
      }
    }
    for (const [t, at] of triangles.entries()) {
      const x = facets[t * 3]!,
        y = facets[t * 3 + 1]!,
        z = facets[t * 3 + 2]!;
      const length = Math.hypot(x, y, z);
      if (!length) continue;
      for (let k = 0; k < 3; k++) {
        const v = indices[at + k]!;
        let sx = 0,
          sy = 0,
          sz = 0;
        for (const other of around.get(corner[v]!)!) {
          const ox = facets[other * 3]!,
            oy = facets[other * 3 + 1]!,
            oz = facets[other * 3 + 2]!;
          const cos = (ox * x + oy * y + oz * z) / (length * (Math.hypot(ox, oy, oz) || 1));
          if (cos < SMOOTH_MIN_COS) continue;
          sx += ox;
          sy += oy;
          sz += oz;
        }
        const scale = unit / (Math.hypot(sx, sy, sz) || 1);
        normals[v * step] = sx * scale;
        normals[v * step + 1] = sy * scale;
        normals[v * step + 2] = sz * scale;
      }
    }
  }
}

export const needsRepair = (material: string) => BLOCK_WALLS.test(material) || DOMES.test(material);

/** Applies every repair to the tile the parts are views of. */
export function repairTile(parts: readonly RepairPart[]): void {
  for (const part of parts) {
    if (BLOCK_WALLS.test(part.material)) turnInvertedWalls(part);
    else if (DOMES.test(part.material)) smoothDomes(part);
  }
}
