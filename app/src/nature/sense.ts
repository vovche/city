// What is round the listener: how far the water is and how many trees stand near. Pure.

/** Rings searched for water, m, and the directions on each. */
const RINGS_M = [3, 6, 10, 15, 20, 25, 30, 35] as const;
const DIRECTIONS = 16;
/** Half the side of the square whose trees are counted, m. */
export const WOOD_HALF_M = 30;

/** Distance to the nearest wet point, m, to the ring's accuracy; null when none is in reach. */
export function waterDistance(
  wet: (x: number, z: number) => boolean,
  x: number,
  z: number,
): number | null {
  if (wet(x, z)) return 0;
  for (const radius of RINGS_M) {
    for (let i = 0; i < DIRECTIONS; i++) {
      const turn = (i / DIRECTIONS) * Math.PI * 2;
      if (wet(x + Math.cos(turn) * radius, z + Math.sin(turn) * radius)) return radius;
    }
  }
  return null;
}
