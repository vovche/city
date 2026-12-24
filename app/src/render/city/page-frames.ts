// Which frame of its page a triangle belongs to, so that every corner fits into 16 bits. Pure.
import {
  CELLS_PER_SIDE,
  FINE_CELLS,
  FRAME_WORDS,
  MAX_FRAMES,
  MAX_STEP,
  TILE_FRAME,
  frameSteps,
} from './page-format';

/** Geometry may reach this far over the edge of its fine cell, or of the tile, m. */
const CELL_OVERHANG_M = 12;
const TILE_OVERHANG_M = 40;
/** Blocks of what lies outside the tile, and how far a triangle may leave its block, m. */
const OUTER_BLOCK_M = 1600;
const OUTER_OVERHANG_M = 220;
/** The last frame takes triangles that fit nowhere else, at whatever precision is left. */
const WIDE_FRAME = MAX_FRAMES - 1;

export interface PageFrames {
  /** Middles and steps per metre of all frames. */
  readonly x: Float64Array;
  readonly z: Float64Array;
  readonly steps: Float64Array;
  /** Frame of a triangle with these corners. */
  pick(ax: number, az: number, bx: number, bz: number, cx: number, cz: number): number;
  /** The frames after the fine cells, as the page stores them. */
  words(): Float32Array;
}

export function createFrames(
  [x0, z0, x1, z1]: readonly [number, number, number, number],
  /** Farthest corner from the middle of the tile, m. */
  reach: number,
): PageFrames {
  const cell = (x1 - x0) / CELLS_PER_SIDE;
  const x = new Float64Array(MAX_FRAMES);
  const z = new Float64Array(MAX_FRAMES);
  const steps = new Float64Array(MAX_FRAMES);
  const reaches = new Float64Array(MAX_FRAMES);
  const set = (frame: number, atX: number, atZ: number, wanted: number): void => {
    x[frame] = atX;
    z[frame] = atZ;
    steps[frame] = frameSteps(wanted);
    reaches[frame] = MAX_STEP / steps[frame]!;
  };
  for (let i = 0; i < FINE_CELLS; i++)
    set(
      i,
      x0 + ((i % CELLS_PER_SIDE) + 0.5) * cell,
      z0 + (Math.floor(i / CELLS_PER_SIDE) + 0.5) * cell,
      cell / 2 + CELL_OVERHANG_M,
    );
  const midX = (x0 + x1) / 2;
  const midZ = (z0 + z1) / 2;
  set(TILE_FRAME, midX, midZ, Math.max(x1 - x0, z1 - z0) / 2 + TILE_OVERHANG_M);
  set(WIDE_FRAME, midX, midZ, Math.max(reach, cell));
  const blocks = new Map<number, number>();
  let used = TILE_FRAME + 1;

  return {
    x,
    z,
    steps,
    pick(ax, az, bx, bz, cx, cz) {
      const fits = (frame: number): boolean => {
        const mx = x[frame]!;
        const mz = z[frame]!;
        const r = reaches[frame]!;
        return (
          Math.abs(ax - mx) < r &&
          Math.abs(bx - mx) < r &&
          Math.abs(cx - mx) < r &&
          Math.abs(az - mz) < r &&
          Math.abs(bz - mz) < r &&
          Math.abs(cz - mz) < r
        );
      };
      const px = (ax + bx + cx) / 3;
      const pz = (az + bz + cz) / 3;
      if (px >= x0 && px < x1 && pz >= z0 && pz < z1) {
        const fine =
          Math.min(CELLS_PER_SIDE - 1, Math.floor((px - x0) / cell)) +
          CELLS_PER_SIDE * Math.min(CELLS_PER_SIDE - 1, Math.floor((pz - z0) / cell));
        if (fits(fine)) return fine;
      }
      if (fits(TILE_FRAME)) return TILE_FRAME;
      const blockX = Math.floor(px / OUTER_BLOCK_M);
      const blockZ = Math.floor(pz / OUTER_BLOCK_M);
      const key = blockX * 4096 + blockZ;
      let outer = blocks.get(key);
      if (outer === undefined && used < WIDE_FRAME) {
        outer = used++;
        blocks.set(key, outer);
        set(
          outer,
          (blockX + 0.5) * OUTER_BLOCK_M,
          (blockZ + 0.5) * OUTER_BLOCK_M,
          OUTER_BLOCK_M / 2 + OUTER_OVERHANG_M,
        );
      }
      return outer !== undefined && fits(outer) ? outer : WIDE_FRAME;
    },
    words() {
      const out = new Float32Array((MAX_FRAMES - TILE_FRAME) * FRAME_WORDS);
      for (let frame = TILE_FRAME; frame < MAX_FRAMES; frame++) {
        if (!steps[frame]) continue;
        const o = (frame - TILE_FRAME) * FRAME_WORDS;
        out[o] = x[frame]!;
        out[o + 1] = z[frame]!;
        out[o + 2] = 1 / steps[frame]!;
      }
      return out;
    },
  };
}
