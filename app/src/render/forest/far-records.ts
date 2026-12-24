// All plants once more, packed for the GPU: four numbers of 32 bits a plant, sorted into blocks so
// that a view draws whole runs. Pure, runs in the worker.
import { crownRadius } from './crown-map';
import type { Plants } from './plants';

/** Side of a block, m. */
export const BLOCK_M = 256;
export const RECORD_WORDS = 4;
/** Plants per row of the texture that holds them. */
export const RECORDS_WIDE = 1024;
/** Steps of a place, a height above sea level and the height of a plant, m. */
export const PLACE_STEP_M = 0.25;
export const GROUND_STEP_M = 1 / 64;
export const HEIGHT_STEP_M = 0.2;
/** A plant with this height is not there. */
export const GONE = 0;

/** Per block: box x0, y0, z0, x1, y1, z1; first plant; plants. */
export const BLOCK_WORDS = 8;

export interface FarRecords {
  readonly count: number;
  /** Corner from which places count, m. */
  readonly x0: number;
  readonly z0: number;
  /** Whole rows of the texture. */
  readonly words: Uint32Array;
  readonly blocks: Float32Array;
  /** Place of plant i of the store among the records. */
  readonly slotOf: Uint32Array;
}

/**
 * Within a block the plants stand in a scattered order, so the first half of a run is every second
 * tree: far away a block draws only the front of its run.
 */
export function packFar(plants: Plants): FarRecords {
  const { count, x0, z0 } = plants;
  const blockOf = (i: number): number =>
    Math.floor((plants.z[i]! - z0) / BLOCK_M) * 4096 + Math.floor((plants.x[i]! - x0) / BLOCK_M);
  const scatter = (i: number): number => (Math.imul(i, 2654435761) >>> 12) & 0xfffff;
  const keys = new Float64Array(count);
  // Block, then scattered rank, then the plant itself: sorts as plain numbers.
  for (let i = 0; i < count; i++)
    keys[i] = blockOf(i) * 2 ** 29 + Math.floor(scatter(i) / 2 ** 9) * 2 ** 18 + (i & 0x3ffff);
  const order = Array.from({ length: count }, (_, i) => i);
  order.sort((a, b) => keys[a]! - keys[b]! || a - b);

  const rows = Math.max(1, Math.ceil(count / RECORDS_WIDE));
  const words = new Uint32Array(rows * RECORDS_WIDE * RECORD_WORDS);
  const slotOf = new Uint32Array(count);
  const blocks: number[] = [];
  let block = -1;
  let at = -BLOCK_WORDS;
  order.forEach((i, slot) => {
    slotOf[i] = slot;
    const [x, y, z, height] = [plants.x[i]!, plants.y[i]!, plants.z[i]!, plants.height[i]!];
    const look = plants.look[i]!;
    const w = slot * RECORD_WORDS;
    words[w] =
      (Math.round((x - x0) / PLACE_STEP_M) & 0x1ffff) | (plants.species[i]! << 17) | (look << 22);
    words[w + 1] = (Math.round((z - z0) / PLACE_STEP_M) & 0x1ffff) | (plants.seed[i]! << 17);
    words[w + 2] =
      Math.min(Math.max(Math.round(y / GROUND_STEP_M), 0), 0xffff) |
      (Math.min(Math.max(Math.round(height / HEIGHT_STEP_M), 1), 255) << 16);
    words[w + 3] = plants.shade[i]! | (plants.open[i]! << 8);
    const r = crownRadius(plants, i);
    if (blockOf(i) !== block) {
      block = blockOf(i);
      at += BLOCK_WORDS;
      blocks.push(Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity, slot, 0);
    }
    blocks[at] = Math.min(blocks[at]!, x - r);
    blocks[at + 1] = Math.min(blocks[at + 1]!, y);
    blocks[at + 2] = Math.min(blocks[at + 2]!, z - r);
    blocks[at + 3] = Math.max(blocks[at + 3]!, x + r);
    blocks[at + 4] = Math.max(blocks[at + 4]!, y + height);
    blocks[at + 5] = Math.max(blocks[at + 5]!, z + r);
    blocks[at + 7]!++;
  });
  // Where in its run a plant stands, 0..255: the last ones leave the picture first.
  for (let b = 0; b < blocks.length; b += BLOCK_WORDS)
    for (let k = 0, first = blocks[b + 6]!, all = blocks[b + 7]!; k < all; k++)
      words[(first + k) * RECORD_WORDS + 3]! |= Math.floor((k * 256) / all) << 16;
  return { count, x0, z0, words, blocks: Float32Array.from(blocks), slotOf };
}

/** Bits of the first word: species from 17 on, width class from 22 on, dry leaves at 24. */
export const RECORD_BITS = { species: 17, width: 22, dry: 24, seed: 17, height: 16 } as const;
