// The connected bodies of a triangle list: which triangles hang together. Pure.

/** Corners closer than this belong together: steps per metre. */
const WELD_STEPS = 50;

export interface Bodies {
  count: number;
  /** Number of the body of every triangle. */
  of: Uint32Array;
}

/** Vertices at the same place, by a hash table over rounded corners. */
function weld(positions: ArrayLike<number>): Uint32Array {
  const count = Math.floor(positions.length / 3);
  let size = 4;
  while (size < count * 2) size *= 2;
  const table = new Int32Array(size).fill(-1);
  const first = new Uint32Array(count);
  const step = (v: number, k: number): number => Math.round(positions[v * 3 + k]! * WELD_STEPS);
  for (let v = 0; v < count; v++) {
    const x = step(v, 0);
    const y = step(v, 1);
    const z = step(v, 2);
    let slot =
      (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & (size - 1);
    for (;;) {
      const other = table[slot]!;
      if (other < 0) {
        table[slot] = v;
        first[v] = v;
        break;
      }
      if (step(other, 0) === x && step(other, 1) === y && step(other, 2) === z) {
        first[v] = other;
        break;
      }
      slot = (slot + 1) & (size - 1);
    }
  }
  return first;
}

export function connectedBodies(positions: ArrayLike<number>, indices: ArrayLike<number>): Bodies {
  const parent = weld(positions);
  const place = parent.slice();
  const root = (start: number): number => {
    let i = start;
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!;
    return i;
  };
  const triangles = Math.floor(indices.length / 3);
  for (let t = 0; t < triangles * 3; t += 3) {
    const a = root(place[indices[t]!]!);
    parent[root(place[indices[t + 1]!]!)] = a;
    parent[root(place[indices[t + 2]!]!)] = a;
  }
  const numbers = new Map<number, number>();
  const of = new Uint32Array(triangles);
  for (let t = 0; t < triangles; t++) {
    const r = root(place[indices[t * 3]!]!);
    let number = numbers.get(r);
    if (number === undefined) numbers.set(r, (number = numbers.size));
    of[t] = number;
  }
  return { count: numbers.size, of };
}

/** Box of every body as x0, y0, z0, x1, y1, z1. */
export function bodyBoxes(
  { count, of }: Bodies,
  positions: ArrayLike<number>,
  indices: ArrayLike<number>,
): Float32Array {
  const boxes = new Float32Array(count * 6);
  for (let b = 0; b < boxes.length; b += 6) {
    boxes.fill(Infinity, b, b + 3);
    boxes.fill(-Infinity, b + 3, b + 6);
  }
  for (let t = 0; t < of.length; t++)
    for (let corner = 0; corner < 3; corner++)
      for (let k = 0; k < 3; k++) {
        const value = positions[indices[t * 3 + corner]! * 3 + k]!;
        const o = of[t]! * 6 + k;
        if (value < boxes[o]!) boxes[o] = value;
        if (value > boxes[o + 3]!) boxes[o + 3] = value;
      }
  return boxes;
}
