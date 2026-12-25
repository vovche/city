// Where a knocked-out player wakes up: on a pavement, well away from where it happened. Pure.
import type { Point } from './route';

/** A walkway as flat point lists (render/pedestrian-network). */
export interface Walkway {
  xs: readonly number[];
  zs: readonly number[];
}

export interface Spot extends Point {
  yaw: number;
}

/** Far enough to be somewhere else, near enough to stay in town, m. */
export const AWAY_M = { least: 300, most: 900 };
export const OFFICER_CLEAR_M = 60;

export function pickRespawnSpot(
  ways: readonly Walkway[],
  from: Point,
  officers: readonly Point[],
  /** Not in a building, in water or on a road lane. */
  safe: (x: number, z: number) => boolean,
  random: () => number,
): Spot | null {
  const spots: Spot[] = [];
  for (const { xs, zs } of ways) {
    for (let i = 1; i < xs.length; i++) {
      const x = (xs[i - 1]! + xs[i]!) / 2;
      const z = (zs[i - 1]! + zs[i]!) / 2;
      const far = Math.hypot(x - from.x, z - from.z);
      if (far < AWAY_M.least || far > AWAY_M.most) continue;
      spots.push({ x, z, yaw: Math.atan2(xs[i - 1]! - xs[i]!, zs[i - 1]! - zs[i]!) });
    }
  }
  while (spots.length > 0) {
    const at = Math.floor(random() * spots.length);
    const spot = spots[at]!;
    spots[at] = spots[spots.length - 1]!;
    spots.pop();
    const watched = officers.some(o => Math.hypot(o.x - spot.x, o.z - spot.z) < OFFICER_CLEAR_M);
    if (!watched && safe(spot.x, spot.z)) return spot;
  }
  return null;
}
