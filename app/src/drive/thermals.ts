// Thermal updrafts over the town: one in every square of a grid, shifted by a fixed amount, so the
// same columns stand in the same places for everybody. Pure.

/** Side of a grid square, m: the next thermal is always a short glide away. */
export const THERMAL_SPACING_M = 350;
/** Farthest a column is shifted from the middle of its square, m. */
export const THERMAL_JITTER_M = 70;
export const THERMAL_RADIUS_M = 42;
/** The column carries up to this height over its ground, m. */
export const THERMAL_CEILING_M = 130;
/** Rise of the air in the middle of a column, m/s. */
export const THERMAL_LIFT_MPS = 3.8;
/** The column by the roof of the glider: low enough to reach from there. */
export const HOME_THERMAL = { x: 722, z: 300 } as const;
/** No column of the grid this close to the home one, m. */
const HOME_CLEAR_M = 200;

export interface Thermal {
  x: number;
  z: number;
}

/** 0…1, the same for the same square. */
function hash(i: number, j: number, salt: number): number {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(salt, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 0xffffffff;
}

function ofSquare(i: number, j: number): Thermal | null {
  const shift = (salt: number) => (hash(i, j, salt) * 2 - 1) * THERMAL_JITTER_M;
  const x = (i + 0.5) * THERMAL_SPACING_M + shift(1);
  const z = (j + 0.5) * THERMAL_SPACING_M + shift(2);
  return Math.hypot(x - HOME_THERMAL.x, z - HOME_THERMAL.z) < HOME_CLEAR_M ? null : { x, z };
}

export function thermalsNear(x: number, z: number, reach: number): Thermal[] {
  const found: Thermal[] = [];
  const low = (v: number) => Math.floor((v - reach - THERMAL_JITTER_M) / THERMAL_SPACING_M);
  const high = (v: number) => Math.floor((v + reach + THERMAL_JITTER_M) / THERMAL_SPACING_M);
  for (let i = low(x); i <= high(x); i++)
    for (let j = low(z); j <= high(z); j++) {
      const t = ofSquare(i, j);
      if (t && Math.hypot(t.x - x, t.z - z) <= reach) found.push(t);
    }
  if (Math.hypot(HOME_THERMAL.x - x, HOME_THERMAL.z - z) <= reach) found.push(HOME_THERMAL);
  return found;
}

/** Rise of the air at a point, m/s: strongest in the middle, none above the ceiling. */
export function liftAt(
  x: number,
  y: number,
  z: number,
  groundAt: (x: number, z: number) => number,
): number {
  let lift = 0;
  for (const t of thermalsNear(x, z, THERMAL_RADIUS_M)) {
    const share = Math.hypot(t.x - x, t.z - z) / THERMAL_RADIUS_M;
    const top = groundAt(t.x, t.z) + THERMAL_CEILING_M;
    if (y < top)
      lift = Math.max(
        lift,
        THERMAL_LIFT_MPS * (1 - 0.5 * share * share) * Math.min(1, (top - y) / 10),
      );
  }
  return lift;
}
