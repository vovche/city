// How low free flight may go. Pure, so the rule is tested without a map.

/** Eye height kept over whatever is below, m. */
export const FLY_CLEARANCE_M = 0.5;
/** A surface higher than the eye by more than this is overhead (a bridge to fly under), m. */
const OVERHEAD_M = 2;

export interface FlyGround {
  /** Terrain height; under water this is the bed, so diving is free down to it. */
  ground: number;
  /** Highest drawn ground (street, pavement, site floor) and bridge deck; null where none. */
  surface: number | null;
  deck: number | null;
}

/** Lowest allowed camera height at a point; `fromY` is the height the camera moved from. */
export function flyFloor({ ground, surface, deck }: FlyGround, fromY: number): number {
  let top = ground;
  for (const y of [surface, deck]) if (y !== null && y > top && fromY >= y - OVERHEAD_M) top = y;
  return top + FLY_CLEARANCE_M;
}
