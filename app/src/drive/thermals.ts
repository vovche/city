// Thermal updrafts over the town: one in every square of a grid, shifted by a fixed amount, so the
// same columns stand in the same places for everybody. Pure.
import { TOWN } from '../app/town';
import { byLan } from './strimka-lan';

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
/** A column put in its place by hand, and how far from it the grid has none, m. */
export interface HomeColumn {
  at: Thermal;
  clearM: number;
}
const OKHTYRKA_COLUMN: HomeColumn = { at: HOME_THERMAL, clearM: 200 };
/** In Kamianets: in the canyon on the way to the Strimka Lan bridge, the only one of the race. */
export const LAN_COLUMN: HomeColumn = { at: byLan(238, -150), clearM: 600 };
const COLUMN = TOWN.id === 'kamianets' ? LAN_COLUMN : OKHTYRKA_COLUMN;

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

function ofSquare(i: number, j: number, { at, clearM }: HomeColumn): Thermal | null {
  const shift = (salt: number) => (hash(i, j, salt) * 2 - 1) * THERMAL_JITTER_M;
  const x = (i + 0.5) * THERMAL_SPACING_M + shift(1);
  const z = (j + 0.5) * THERMAL_SPACING_M + shift(2);
  return Math.hypot(x - at.x, z - at.z) < clearM ? null : { x, z };
}

export function thermalsNear(x: number, z: number, reach: number, home = COLUMN): Thermal[] {
  const found: Thermal[] = [];
  const low = (v: number) => Math.floor((v - reach - THERMAL_JITTER_M) / THERMAL_SPACING_M);
  const high = (v: number) => Math.floor((v + reach + THERMAL_JITTER_M) / THERMAL_SPACING_M);
  for (let i = low(x); i <= high(x); i++)
    for (let j = low(z); j <= high(z); j++) {
      const t = ofSquare(i, j, home);
      if (t && Math.hypot(t.x - x, t.z - z) <= reach) found.push(t);
    }
  if (Math.hypot(home.at.x - x, home.at.z - z) <= reach) found.push(home.at);
  return found;
}

/** Rise of the air at a point, m/s: strongest in the middle, none above the ceiling. */
export function liftAt(
  x: number,
  y: number,
  z: number,
  groundAt: (x: number, z: number) => number,
  home = COLUMN,
): number {
  let lift = 0;
  for (const t of thermalsNear(x, z, THERMAL_RADIUS_M, home)) {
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
