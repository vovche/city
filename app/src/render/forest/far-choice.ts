// Chooses the blocks of far trees a camera sees, nearest first. Runs every frame: no allocations
// that grow. Pure.
import { isBoxSeen, type CullView } from '../city/page-cull';
import { BLOCK_WORDS, type FarRecords } from './far-records';

export interface FarReach {
  /** From here on fewer trees stand for all, m. */
  thin: number;
  /** End of the forest, m. */
  end: number;
}

/** Arguments of a multi-draw: byte offsets and counts of indices. */
export interface FarRuns {
  readonly first: Int32Array;
  readonly count: Int32Array;
  length: number;
  trees: number;
}

/** The shader lets a tree shrink over this share of the ranks. */
const RANK_MARGIN = 1 / 12;
const INDICES = 6;
const MOST_BLOCKS = 4096;

export function createFarChoice(far: FarRecords) {
  const { blocks } = far;
  const all = blocks.length / BLOCK_WORDS;
  const order = new Float64Array(MOST_BLOCKS);
  const runs: FarRuns = {
    first: new Int32Array(MOST_BLOCKS),
    count: new Int32Array(MOST_BLOCKS),
    length: 0,
    trees: 0,
  };

  return (view: CullView, { thin, end }: FarReach): FarRuns => {
    const x = view.eye[0]!;
    const y = view.eye[1]!;
    const z = view.eye[2]!;
    let seen = 0;
    for (let b = 0; b < all && seen < MOST_BLOCKS; b++) {
      const at = b * BLOCK_WORDS;
      const dx = Math.max(blocks[at]! - x, 0, x - blocks[at + 3]!);
      const dy = Math.max(blocks[at + 1]! - y, 0, y - blocks[at + 4]!);
      const dz = Math.max(blocks[at + 2]! - z, 0, z - blocks[at + 5]!);
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > end * end || !isBoxSeen(blocks, at, view.planes)) continue;
      order[seen++] = Math.round(Math.sqrt(d2)) * 65536 + b;
    }
    if (seen > 1) order.subarray(0, seen).sort();
    runs.length = seen;
    runs.trees = 0;
    for (let k = 0; k < seen; k++) {
      const key = order[k]!;
      const at = (key % 65536) * BLOCK_WORDS;
      const away = Math.floor(key / 65536);
      const share = Math.min(1, thin / Math.max(away, 1) + RANK_MARGIN);
      const trees = Math.ceil(blocks[at + 7]! * share);
      runs.first[k] = blocks[at + 6]! * INDICES * 4;
      runs.count[k] = trees * INDICES;
      runs.trees += trees;
    }
    return runs;
  };
}
