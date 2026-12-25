// How many officers there are and where: at least one per 4×2 block of city tiles, more for every
// second star. Pure.

/** Edge of one city tile, m (chunks.json `tileSize`). */
export const CITY_TILE_M = 920;
/** One officer for a block of 4 × 2 tiles. */
export const BLOCK_X_M = CITY_TILE_M * 4;
export const BLOCK_Z_M = CITY_TILE_M * 2;
/** Blocks around the player that have an officer: this many to every side. */
const AROUND = 1;
/** An officer of another block gets a body this near to the player, m. */
export const BODY_REACH_M = 100;

/** Running speed of the officers by stars, m/s; the player runs at 7. */
export const CHASE_MPS = [4, 4.4, 4.8, 5.2, 5.6, 6] as const;
/** How far an officer sees by stars, m. */
export const SIGHT_M = [35, 40, 45, 50, 55, 60] as const;
/** Police cars by stars. */
export const PATROL_CARS = [0, 0, 1, 1, 2, 2] as const;

export interface Block {
  key: string;
  x: number;
  z: number;
  /** The player is in it. */
  home: boolean;
}

/** The blocks around (x, z) with the point where each one's officer is now. */
export function blocksAround(x: number, z: number, timeS: number): Block[] {
  const ix = Math.floor(x / BLOCK_X_M);
  const iz = Math.floor(z / BLOCK_Z_M);
  const list: Block[] = [];
  for (let dx = -AROUND; dx <= AROUND; dx++) {
    for (let dz = -AROUND; dz <= AROUND; dz++) {
      const bx = ix + dx;
      const bz = iz + dz;
      // A slow round through the middle of the block, its own for every block.
      const turn = timeS * 0.002 + bx * 2.1 + bz * 3.7;
      list.push({
        key: `${bx},${bz}`,
        x: (bx + 0.5 + Math.cos(turn) * 0.3) * BLOCK_X_M,
        z: (bz + 0.5 + Math.sin(turn) * 0.3) * BLOCK_Z_M,
        home: dx === 0 && dz === 0,
      });
    }
  }
  return list;
}

/** Officers with a body that the chase wants beside the one on the beat. */
export const huntersFor = (stars: number): number => Math.ceil(stars / 2);
