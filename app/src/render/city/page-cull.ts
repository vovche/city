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

export const createDrawRuns = (capacity = 2048): DrawRuns => ({
  first: new Int32Array(capacity),
  count: new Int32Array(capacity),
  length: 0,
  indices: 0,
});

const SMALL = (1 << BUCKET.detail) | (1 << BUCKET.masked);

export function isBoxSeen(boxes: Float32Array, at: number, planes: Float64Array): boolean {
  for (let p = 0; p < planes.length; p += 4) {
    const a = planes[p]!;
    const b = planes[p + 1]!;
    const c = planes[p + 2]!;
    const x = boxes[a > 0 ? at + 3 : at]!;
    const y = boxes[b > 0 ? at + 4 : at + 1]!;
    const z = boxes[c > 0 ? at + 5 : at + 2]!;
    if (a * x + b * y + c * z + planes[p + 3]! < 0) return false;
  }
  return true;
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

/** Fills `out` with the visible runs of the draw classes in `buckets` (bits by `BUCKET`). */
export function selectRuns(page: StoredPage, buckets: number, view: CullView, out: DrawRuns): void {
  out.length = 0;
  out.indices = 0;
  const { ranges, boxes, holes, indexBytes } = page;
  if (!isBoxSeen(page.box, 0, view.planes)) return;
  const eyeX = view.eye[0]!;
  const eyeZ = view.eye[2]!;
  let hole = 0;
  for (let r = 0, box = 0; r < ranges.length; r += RANGE_WORDS, box += BOX_WORDS) {
    const bucket = 1 << ranges[r + RANGE.bucket]!;
    if (!(bucket & buckets)) continue;
    const dx = Math.max(boxes[box]! - eyeX, 0, eyeX - boxes[box + 3]!);
    const dz = Math.max(boxes[box + 2]! - eyeZ, 0, eyeZ - boxes[box + 5]!);
    const distance = Math.sqrt(dx * dx + dz * dz);
    if (bucket & SMALL && distance > view.smallReach) continue;
    let count = ranges[r + RANGE.ends + PIECE_CLASSES - 1]!;
    for (let k = 0; k < PIECE_CLASSES - 1; k++)
      if (distance > PIECE_SIZES_M[k]! * view.reachPerMetre) {
        count = ranges[r + RANGE.ends + k]!;
        break;
      }
    if (!count || !isBoxSeen(boxes, box, view.planes)) continue;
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
