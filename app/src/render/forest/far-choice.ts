// Chooses the blocks of far trees a camera sees, nearest first. Runs every frame: no allocations
// that grow. Pure.
import { isBoxSeen, sameCoordinates, type CullView } from '../city/page-cull';
import { BLOCK_M, BLOCK_WORDS, type FarRecords } from './far-records';

export interface FarReach {
  /** From here on fewer trees stand for all, m. */
  thin: number;
  /** End of the forest, m. */
  end: number;
}

/** Borrowed multi-draw arguments for this camera: byte offsets and counts of indices. */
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
const HALF_AREA_M = BLOCK_M / 2;

function selection(view: CullView, blocks: Float32Array) {
  return {
    x: NaN,
    y: NaN,
    z: NaN,
    planes: view.planes.slice(),
    thin: NaN,
    end: NaN,
    x0: 0,
    x1: 0,
    z0: 0,
    z1: 0,
    ids: new Uint32Array(blocks.length / BLOCK_WORDS),
    size: 0,
    runs: {
      first: new Int32Array(MOST_BLOCKS),
      count: new Int32Array(MOST_BLOCKS),
      length: 0,
      trees: 0,
    },
  };
}

type Selection = ReturnType<typeof selection>;

/** Keep every block within reach of any eye in this square, at any height.
 * The exact 3D test below still decides what to draw, in the original block order. */
function collect(saved: Selection, blocks: Float32Array, x: number, z: number, end: number) {
  saved.x0 = x - HALF_AREA_M;
  saved.x1 = x + HALF_AREA_M;
  saved.z0 = z - HALF_AREA_M;
  saved.z1 = z + HALF_AREA_M;
  saved.end = end;
  saved.size = 0;
  for (let b = 0; b < saved.ids.length; b++) {
    const at = b * BLOCK_WORDS;
    const dz = Math.max(blocks[at + 2]! - saved.z1, 0, saved.z0 - blocks[at + 5]!);
    if (dz * dz > end * end) continue;
    const dx = Math.max(blocks[at]! - saved.x1, 0, saved.x0 - blocks[at + 3]!);
    if (dx * dx + dz * dz > end * end) continue;
    saved.ids[saved.size++] = b;
  }
}

export function createFarChoice({ blocks }: FarRecords) {
  const order = new Float64Array(MOST_BLOCKS);
  // The main camera and street reflection each update their own view in place.
  const cameras = new WeakMap<CullView, Selection>();

  return (view: CullView, { thin, end }: FarReach): FarRuns => {
    let saved = cameras.get(view);
    if (!saved) cameras.set(view, (saved = selection(view, blocks)));
    const { runs, ids } = saved;
    const x = view.eye[0]!;
    const y = view.eye[1]!;
    const z = view.eye[2]!;
    if (
      thin === saved.thin &&
      end === saved.end &&
      x === saved.x &&
      y === saved.y &&
      z === saved.z &&
      sameCoordinates(view.planes, saved.planes)
    )
      return runs;

    if (end !== saved.end || x < saved.x0 || x > saved.x1 || z < saved.z0 || z > saved.z1)
      collect(saved, blocks, x, z, end);
    saved.thin = thin;
    saved.x = x;
    saved.y = y;
    saved.z = z;
    if (saved.planes.length !== view.planes.length) saved.planes = view.planes.slice();
    else saved.planes.set(view.planes);

    let seen = 0;
    for (let i = 0; i < saved.size && seen < MOST_BLOCKS; i++) {
      const b = ids[i]!;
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
