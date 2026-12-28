// The order of the triangles of a page and the ranges that come out of it. Pure.
import {
  BOX_WORDS,
  KEY_FRAME_BITS,
  PIECE_CLASSES,
  RANGE,
  RANGE_WORDS,
  type PageThing,
} from './page-format';
import type { PageMember } from './page-members';
import type { PageFrames } from './page-frames';
import type { ThingPlan } from './page-things';

/** Sort key, from the top: draw class 3 bits, ground level 3, frame 5, size class 3. */
const SIZE_BITS = 3;
const SIZE_MASK = (1 << SIZE_BITS) - 1;
const FRAME_MASK = (1 << KEY_FRAME_BITS) - 1;
export const LEVEL_SHIFT = SIZE_BITS + KEY_FRAME_BITS;
export const BUCKET_SHIFT = LEVEL_SHIFT + 3;
const SORT_KEYS = 1 << (BUCKET_SHIFT + 3);

/** The triangles before sorting: where each one comes from and where it belongs. */
interface Triangles {
  count: number;
  keys: Uint16Array;
  /** Number of the thing it is part of plus one, or 0. */
  owners: Uint16Array;
  member: Uint16Array;
  /** Its first place in the index list of the member. */
  first: Uint32Array;
}

export interface PageOrder {
  triangles: Triangles;
  /** Triangle numbers in drawing order. */
  order: Uint32Array;
  /** Frame of every triangle, in drawing order. */
  frames: Uint8Array;
  ranges: Uint32Array;
  boxes: Float32Array;
  things: PageThing[];
}

function collect(members: readonly PageMember[], frames: PageFrames): Triangles {
  let count = 0;
  for (const { part } of members) count += Math.floor(part.indices.length / 3);
  const keys = new Uint16Array(count);
  const owners = new Uint16Array(count);
  const member = new Uint16Array(count);
  const first = new Uint32Array(count);
  let at = 0;
  for (let m = 0; m < members.length; m++) {
    const { part, key, pieces, owner } = members[m]!;
    const { positions: p, indices } = part;
    for (let t = 0; t + 2 < indices.length; t += 3, at++) {
      const a = indices[t]! * 3;
      const b = indices[t + 1]! * 3;
      const c = indices[t + 2]! * 3;
      const frame = frames.pick(p[a]!, p[a + 2]!, p[b]!, p[b + 2]!, p[c]!, p[c + 2]!);
      keys[at] = key | (frame << SIZE_BITS) | (pieces ? pieces.sizes[t / 3]! : 0);
      owners[at] = typeof owner === 'number' ? owner : owner[t / 3]!;
      member[at] = m;
      first[at] = t;
    }
  }
  return { count, keys, owners, member, first };
}

/** Stable counting sort of triangle numbers by one of their properties. */
function sortBy(order: Uint32Array, keys: Uint16Array, count: number): Uint32Array {
  const starts = new Uint32Array(count + 1);
  for (let i = 0; i < order.length; i++) {
    const k = keys[order[i]!]! + 1;
    starts[k] = starts[k]! + 1;
  }
  for (let k = 0; k < count; k++) starts[k + 1] = starts[k + 1]! + starts[k]!;
  const out = new Uint32Array(order.length);
  for (let i = 0; i < order.length; i++) {
    const t = order[i]!;
    const k = keys[t]!;
    out[starts[k]!] = t;
    starts[k] = starts[k]! + 1;
  }
  return out;
}

function grow(box: Float64Array, o: number, x: number, y: number, z: number): void {
  if (x < box[o]!) box[o] = x;
  if (y < box[o + 1]!) box[o + 1] = y;
  if (z < box[o + 2]!) box[o + 2] = z;
  if (x > box[o + 3]!) box[o + 3] = x;
  if (y > box[o + 4]!) box[o + 4] = y;
  if (z > box[o + 5]!) box[o + 5] = z;
}

const emptyBoxes = (count: number): Float64Array => {
  const boxes = new Float64Array(count * BOX_WORDS).fill(Infinity);
  for (let o = 3; o < boxes.length; o += BOX_WORDS) boxes.fill(-Infinity, o, o + 3);
  return boxes;
};

export function orderTriangles(
  members: readonly PageMember[],
  pageFrames: PageFrames,
  plan: ThingPlan,
): PageOrder {
  const triangles = collect(members, pageFrames);
  const { count, keys, owners, member, first } = triangles;
  let order = new Uint32Array(count);
  for (let i = 0; i < count; i++) order[i] = i;
  // The triangles of one thing end up side by side inside every range and size class.
  if (plan.things.length) order = sortBy(order, owners, plan.things.length + 1) as typeof order;
  order = sortBy(order, keys, SORT_KEYS) as typeof order;

  let rangeCount = 0;
  for (let i = 0, open = -1; i < count; i++) {
    const key = keys[order[i]!]! >> SIZE_BITS;
    if (key !== open) rangeCount++;
    open = key;
  }
  const ranges = new Uint32Array(rangeCount * RANGE_WORDS);
  const boxes = emptyBoxes(rangeCount);
  const frames = new Uint8Array(count);
  const thingBoxes = emptyBoxes(plan.things.length);
  const runs = plan.things.map(() => [] as [number, number][]);
  for (let i = 0, open = -1, range = -1; i < count; i++) {
    const t = order[i]!;
    const key = keys[t]!;
    if (key >> SIZE_BITS !== open) {
      open = key >> SIZE_BITS;
      range++;
      const word = range * RANGE_WORDS;
      ranges[word + RANGE.frame] = open & FRAME_MASK;
      ranges[word + RANGE.first] = i * 3;
    }
    frames[i] = open & FRAME_MASK;
    const end = range * RANGE_WORDS + RANGE.ends + (key & SIZE_MASK);
    ranges[end] = ranges[end]! + 3;
    // A range can contain both grass and paving. Keep its original order, bounds and LOD.
    const { part, draws } = members[member[t]!]!;
    const mask = range * RANGE_WORDS + RANGE.draws;
    ranges[mask] = ranges[mask]! | draws;
    const { positions: p, indices } = part;
    const owner = owners[t]!;
    for (let k = 0; k < 3; k++) {
      const v = indices[first[t]! + k]! * 3;
      grow(boxes, range * BOX_WORDS, p[v]!, p[v + 1]!, p[v + 2]!);
      if (owner) grow(thingBoxes, (owner - 1) * BOX_WORDS, p[v]!, p[v + 1]!, p[v + 2]!);
    }
    if (!owner) continue;
    const own = runs[owner - 1]!;
    const last = own.at(-1);
    if (last && last[0] + last[1] === i * 3) last[1] += 3;
    else own.push([i * 3, 3]);
  }
  // Counts of the size classes become running ends.
  for (let r = RANGE.ends; r < ranges.length; r += RANGE_WORDS)
    for (let k = 1; k < PIECE_CLASSES; k++) ranges[r + k] = ranges[r + k]! + ranges[r + k - 1]!;
  const things = plan.things.flatMap((thing, i) =>
    runs[i]!.length
      ? [{ ...thing, box: [...thingBoxes.subarray(i * 6, i * 6 + 6)], runs: runs[i]! }]
      : [],
  );
  return { triangles, order, frames, ranges, boxes: Float32Array.from(boxes), things };
}
