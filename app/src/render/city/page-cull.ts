// Chooses the index runs of a page that a camera can see. Runs every frame: no allocations. Pure.
import { BOX_WORDS, BUCKET, PIECE_CLASSES, PIECE_SIZES_M, RANGE, RANGE_WORDS } from './page-format';
import type { StoredPage } from './page-store';

export interface CullView {
  /** Eye in the world, m. */
  readonly eye: Float64Array;
  /** Planes a, b, c, d of the view in the world; a point is outside where the sum is negative. */
  readonly planes: Float64Array;
  /** Small things (poles, fences, signs) end here, m. */
  smallReach: number;
  /** Distance at which a piece of one metre becomes too small to draw, m; Infinity draws all. */
  reachPerMetre: number;
}

/** Runs for one draw call: offsets in bytes, counts in indices. */
export interface DrawRuns {
  readonly first: Int32Array;
  readonly count: Int32Array;
  length: number;
  indices: number;
}

export const MAX_DRAW_RUNS = 2048;
export const createDrawRuns = (capacity = MAX_DRAW_RUNS): DrawRuns => ({
  first: new Int32Array(capacity),
  count: new Int32Array(capacity),
  length: 0,
  indices: 0,
});

const SMALL = (1 << BUCKET.detail) | (1 << BUCKET.masked);

/** A camera mutates its arrays in place, so compare with a snapshot of the values. */
export function sameCoordinates(a: Float64Array, b: ArrayLike<number>): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

// Test the corner furthest along each plane normal (+1) or the opposite corner (-1).
function cornersInside(
  boxes: Float32Array,
  at: number,
  planes: Float64Array,
  sign: 1 | -1,
): boolean {
  for (let p = 0; p < planes.length; p += 4) {
    const a = planes[p]!;
    const b = planes[p + 1]!;
    const c = planes[p + 2]!;
    const x = boxes[sign * a > 0 ? at + 3 : at]!;
    const y = boxes[sign * b > 0 ? at + 4 : at + 1]!;
    const z = boxes[sign * c > 0 ? at + 5 : at + 2]!;
    if (a * x + b * y + c * z + planes[p + 3]! < 0) return false;
  }
  return true;
}

/** The box may be visible if its best corner passes every plane. */
export function isBoxSeen(boxes: Float32Array, at: number, planes: Float64Array): boolean {
  return cornersInside(boxes, at, planes, 1);
}

/** If the worst corner passes each plane, every range in the box passes as well. */
export function isBoxInside(box: Float32Array, planes: Float64Array): boolean {
  return cornersInside(box, 0, planes, -1);
}

/** The geometry may overhang its tile. Use the actual box for the distance lower bound. */
export function beyondDetail(box: Float32Array, view: CullView): boolean {
  const x = view.eye[0]!;
  const z = view.eye[2]!;
  const dx = Math.max(box[0]! - x, 0, x - box[3]!);
  const dz = Math.max(box[2]! - z, 0, z - box[5]!);
  return (
    Math.sqrt(dx * dx + dz * dz) > Math.max(view.smallReach, PIECE_SIZES_M[0] * view.reachPerMetre)
  );
}

function push(out: DrawRuns, from: number, to: number, bytes: number): void {
  if (to <= from) return;
  const last = out.length - 1;
  out.indices += to - from;
  if (last >= 0 && out.first[last]! + out.count[last]! * bytes === from * bytes) {
    out.count[last] = out.count[last]! + to - from;
    return;
  }
  // A full list loses the farthest runs instead of the frame.
  if (out.length === out.first.length) return;
  out.first[out.length] = from * bytes;
  out.count[out.length] = to - from;
  out.length++;
}

/** The range numbers for a program never change while its page is loaded. */
export function pageRanges(page: StoredPage, passes: number): Uint32Array {
  const rangeIds: number[] = [];
  for (let r = 0; r < page.ranges.length; r += RANGE_WORDS) {
    if (page.ranges[r + RANGE.draws]! & passes) rangeIds.push(r / RANGE_WORDS);
  }
  return Uint32Array.from(rangeIds);
}

/** Fills `out` with visible runs of the given ranges on a page already inside the frustum. */
export function selectRuns(
  page: StoredPage,
  rangeIds: Uint32Array,
  view: CullView,
  out: DrawRuns,
  wholePageVisible = false,
): void {
  out.length = 0;
  out.indices = 0;
  const { ranges, boxes, holes, indexBytes } = page;
  const eyeX = view.eye[0]!;
  const eyeZ = view.eye[2]!;
  let hole = 0;
  for (let i = 0; i < rangeIds.length; i++) {
    const range = rangeIds[i]!;
    const r = range * RANGE_WORDS;
    const box = range * BOX_WORDS;
    const draws = ranges[r + RANGE.draws]!;
    const dx = Math.max(boxes[box]! - eyeX, 0, eyeX - boxes[box + 3]!);
    const dz = Math.max(boxes[box + 2]! - eyeZ, 0, eyeZ - boxes[box + 5]!);
    const distance = Math.sqrt(dx * dx + dz * dz);
    if (draws & SMALL && distance > view.smallReach) continue;
    let count = ranges[r + RANGE.ends + PIECE_CLASSES - 1]!;
    for (let k = 0; k < PIECE_CLASSES - 1; k++)
      if (distance > PIECE_SIZES_M[k]! * view.reachPerMetre) {
        count = ranges[r + RANGE.ends + k]!;
        break;
      }
    if (!count || (!wholePageVisible && !isBoxSeen(boxes, box, view.planes))) continue;
    let from = ranges[r + RANGE.first]!;
    const end = from + count;
    // Holes and ranges are both sorted: walk them side by side.
    while (hole < holes.length && holes[hole + 1]! <= from) hole += 2;
    for (let h = hole; h < holes.length && holes[h]! < end; h += 2) {
      push(out, from, holes[h]!, indexBytes);
      from = Math.max(from, holes[h + 1]!);
    }
    push(out, from, end, indexBytes);
  }
}
