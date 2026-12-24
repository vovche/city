// The three levels of the ground map around the eye, cut into blocks. A block keeps its place in the
// texture as long as it is needed: the picture repeats every 8 blocks, so nothing ever moves. Pure.

/** Blocks per side of a level, and texels per side of a block. */
export const BLOCKS = 8;
export const LEVELS = 3;

export interface CoverLevel {
  texelM: number;
  blockM: number;
  /** The level shows this far around the eye, m; its last fifth fades into the next level. */
  reachM: number;
}

/** Blocks are loaded a bit further than the level shows, m per m of reach. */
const AHEAD = 1.08;

export interface CoverGrid {
  /** Texels per side of a block and of a whole level. */
  blockSide: number;
  side: number;
  levels: readonly CoverLevel[];
}

/** 0.5 m, 2 m and 9 m per texel; phones get half of that. */
export function coverGrid(lean: boolean): CoverGrid {
  const blockSide = lean ? 64 : 128;
  const texels = lean ? [1, 4, 18] : [0.5, 2, 9];
  return {
    blockSide,
    side: blockSide * BLOCKS,
    levels: texels.map(texelM => ({
      texelM,
      blockM: texelM * blockSide,
      reachM: texelM * blockSide * 3.1,
    })),
  };
}

/** Place of a block in a level, 0 .. BLOCKS^2 - 1. */
export const slotOf = (bx: number, bz: number): number =>
  (bz & (BLOCKS - 1)) * BLOCKS + (bx & (BLOCKS - 1));

export interface BlockId {
  level: number;
  bx: number;
  bz: number;
}

const blockDistance = (blockM: number, bx: number, bz: number, x: number, z: number): number =>
  Math.hypot(
    Math.max(bx * blockM - x, 0, x - (bx + 1) * blockM),
    Math.max(bz * blockM - z, 0, z - (bz + 1) * blockM),
  );

/**
 * The missing block that is needed first, or null. `has(level, slot, bx, bz)`: it is there or on
 * its way. Near ones come before far ones, fine ones before coarse ones.
 */
export function nextBlock(
  grid: CoverGrid,
  x: number,
  z: number,
  has: (level: number, slot: number, bx: number, bz: number) => boolean,
): BlockId | null {
  let best: BlockId | null = null;
  let bestRank = Infinity;
  for (let level = 0; level < grid.levels.length; level++) {
    const { blockM, reachM } = grid.levels[level]!;
    const reach = reachM * AHEAD;
    for (let bz = Math.floor((z - reach) / blockM); bz <= Math.floor((z + reach) / blockM); bz++)
      for (
        let bx = Math.floor((x - reach) / blockM);
        bx <= Math.floor((x + reach) / blockM);
        bx++
      ) {
        const distance = blockDistance(blockM, bx, bz, x, z);
        const rank = distance / reach + level * 0.4;
        if (distance > reach || rank >= bestRank || has(level, slotOf(bx, bz), bx, bz)) continue;
        best = { level, bx, bz };
        bestRank = rank;
      }
  }
  return best;
}

/** Metres around the eye a level can show with the blocks it has. */
export function readyReach(
  { blockM, reachM, texelM }: CoverLevel,
  x: number,
  z: number,
  has: (slot: number, bx: number, bz: number) => boolean,
): number {
  let reach = reachM;
  for (let bz = Math.floor((z - reachM) / blockM); bz <= Math.floor((z + reachM) / blockM); bz++)
    for (let bx = Math.floor((x - reachM) / blockM); bx <= Math.floor((x + reachM) / blockM); bx++)
      if (!has(slotOf(bx, bz), bx, bz))
        reach = Math.min(reach, blockDistance(blockM, bx, bz, x, z) - 4 * texelM);
  return Math.max(reach, 0);
}
