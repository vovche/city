// The connected pieces of a mesh: how big each one is, which decides how far away it is drawn,
// and a number of its own, so that walls, windows and fence panels can differ. Pure.
import { PIECE_CLASSES, PIECE_SIZES_M } from './page-format';

export interface Pieces {
  /** Size class of every triangle, see `PIECE_SIZES_M`. */
  sizes: Uint8Array;
  /** Number of the piece of every triangle, 0-255, the same whenever the tile loads. */
  seeds: Uint8Array;
}

/** Corners closer than this belong together: steps per metre. */
const WELD_STEPS = 50;
/** A piece with this much of its surface upright counts as a wall, not as a slab. */
const UPRIGHT_SHARE = 0.7;
const BOX = 6;

/** First vertex at the same place, for every vertex. */
export function weld(positions: Float32Array): Int32Array {
  const count = positions.length / 3;
  const steps = new Int32Array(positions.length);
  for (let i = 0; i < steps.length; i++) steps[i] = Math.round(positions[i]! * WELD_STEPS);
  let size = 4;
  while (size < count * 2) size *= 2;
  const table = new Int32Array(size).fill(-1);
  const first = new Int32Array(count);
  for (let v = 0; v < count; v++) {
    const x = steps[v * 3]!;
    const y = steps[v * 3 + 1]!;
    const z = steps[v * 3 + 2]!;
    let slot =
      (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & (size - 1);
    for (;;) {
      const other = table[slot]!;
      if (other < 0) {
        table[slot] = v;
        first[v] = v;
        break;
      }
      const o = other * 3;
      if (steps[o] === x && steps[o + 1] === y && steps[o + 2] === z) {
        first[v] = other;
        break;
      }
      slot = (slot + 1) & (size - 1);
    }
  }
  return first;
}

/** `flat`: pieces that lie on the ground; their length does not make them easier to see. */
export function measurePieces(
  positions: Float32Array,
  indices: ArrayLike<number>,
  flat: boolean,
): Pieces {
  const count = positions.length / 3;
  const triangles = Math.floor(indices.length / 3);
  const place = weld(positions);
  const parent = new Int32Array(count);
  for (let i = 0; i < count; i++) parent[i] = i;
  const root = (start: number): number => {
    let i = start;
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!;
    return i;
  };
  for (let t = 0; t < triangles * 3; t += 3) {
    const a = root(place[indices[t]!]!);
    parent[root(place[indices[t + 1]!]!)] = a;
    parent[root(place[indices[t + 2]!]!)] = a;
  }

  const area = new Float64Array(count);
  const upright = new Float64Array(count);
  /** Widest triangle of the piece, measured across its longest side, m. */
  const width = new Float32Array(count);
  const box = new Float32Array(count * BOX).fill(Infinity);
  for (let t = 0; t < triangles * 3; t += 3) {
    const a = indices[t]! * 3;
    const b = indices[t + 1]! * 3;
    const c = indices[t + 2]! * 3;
    const ux = positions[b]! - positions[a]!;
    const uy = positions[b + 1]! - positions[a + 1]!;
    const uz = positions[b + 2]! - positions[a + 2]!;
    const vx = positions[c]! - positions[a]!;
    const vy = positions[c + 1]! - positions[a + 1]!;
    const vz = positions[c + 2]! - positions[a + 2]!;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const doubled = Math.hypot(nx, ny, nz);
    const longest = Math.sqrt(
      Math.max(
        ux * ux + uy * uy + uz * uz,
        vx * vx + vy * vy + vz * vz,
        (vx - ux) ** 2 + (vy - uy) ** 2 + (vz - uz) ** 2,
      ),
    );
    const r = root(place[indices[t]!]!);
    area[r] = area[r]! + doubled;
    upright[r] = upright[r]! + Math.hypot(nx, nz);
    if (longest > 0) width[r] = Math.max(width[r]!, doubled / longest);
    const o = r * BOX;
    for (let corner = 0; corner < 3; corner++) {
      const p = indices[t + corner]! * 3;
      for (let k = 0; k < 3; k++) {
        const value = positions[p + k]!;
        if (value < box[o + k]!) box[o + k] = value;
        if (-value < box[o + 3 + k]!) box[o + 3 + k] = -value;
      }
    }
  }

  const size = new Uint8Array(count);
  const seed = new Uint8Array(count);
  for (let r = 0; r < count; r++) {
    if (parent[r] !== r || !area[r]) continue;
    const o = r * BOX;
    const across = Math.hypot(-box[o + 3]! - box[o]!, -box[o + 5]! - box[o + 2]!);
    const high = -box[o + 4]! - box[o + 1]!;
    const wall = !flat && upright[r]! > UPRIGHT_SHARE * area[r]!;
    const seen = wall ? Math.max(width[r]!, Math.min(high, across)) : width[r]!;
    let rank = 0;
    while (rank < PIECE_CLASSES - 1 && seen < PIECE_SIZES_M[rank]!) rank++;
    size[r] = rank;
    const mixed =
      Math.imul(Math.round(box[o]! - box[o + 3]!), 0x27d4eb2d) ^
      Math.imul(Math.round(box[o + 2]! - box[o + 5]!), 0x165667b1) ^
      Math.imul(Math.round(box[o + 1]!), 0x9e3779b1);
    seed[r] = (mixed ^ (mixed >>> 13)) >>> 8;
  }
  const sizes = new Uint8Array(triangles);
  const seeds = new Uint8Array(triangles);
  for (let t = 0; t < triangles; t++) {
    const r = root(place[indices[t * 3]!]!);
    sizes[t] = size[r]!;
    seeds[t] = seed[r]!;
  }
  return { sizes, seeds };
}
