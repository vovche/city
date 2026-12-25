// Where the potholes of dirt roads and the deep puddles of asphalt lie: a fixed function of the
// place, so what is drawn and what grips the wheels are the same spots. Pure.
import type { SurfaceKind } from './surface-kind';

export interface Spot {
  x: number;
  z: number;
  /** m */
  radius: number;
  /** A hole that can hold a wheel; otherwise a puddle on a hard road. */
  hole: boolean;
}

/** One candidate in every square of this side, m. */
export const SPOT_CELL_M = 6;
const HOLE_SHARE = 0.14;
const PUDDLE_SHARE = 0.06;

/** 0..1, the same on every run. */
function dice(cx: number, cz: number, salt: number): number {
  let h = Math.imul(cx | 0, 374761393) ^ Math.imul(cz | 0, 668265263) ^ Math.imul(salt, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** The spot of the square (cx, cz), if the ground there can have one. */
export function spotInCell(
  cx: number,
  cz: number,
  kindAt: (x: number, z: number) => SurfaceKind,
): Spot | null {
  const roll = dice(cx, cz, 1);
  if (roll >= HOLE_SHARE) return null;
  const x = (cx + 0.2 + 0.6 * dice(cx, cz, 2)) * SPOT_CELL_M;
  const z = (cz + 0.2 + 0.6 * dice(cx, cz, 3)) * SPOT_CELL_M;
  const kind = kindAt(x, z);
  if (kind === 'dirt' || kind === 'gravel')
    return { x, z, radius: 0.8 + 0.5 * dice(cx, cz, 4), hole: true };
  if (kind === 'asphalt' && roll < PUDDLE_SHARE)
    return { x, z, radius: 1 + dice(cx, cz, 4), hole: false };
  return null;
}

/** The spot a car at (x, z) stands in; `reach`: half the track of its wheels, m. */
export function spotAt(
  x: number,
  z: number,
  kindAt: (x: number, z: number) => SurfaceKind,
  reach = 0.6,
): Spot | null {
  const spot = spotInCell(Math.floor(x / SPOT_CELL_M), Math.floor(z / SPOT_CELL_M), kindAt);
  return spot && Math.hypot(spot.x - x, spot.z - z) <= spot.radius + reach ? spot : null;
}
