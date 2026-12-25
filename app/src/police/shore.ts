// Police stay on dry land: the bank they make for while the player is on the water, and a way
// there that does not cross it. Pure.
import type { Point } from './route';

export type Wet = (x: number, z: number) => boolean;

const RING_M = 3;
const FARTHEST_M = 120;
const DIRECTIONS = 24;
/** Back from the edge, so that nobody stands with their toes in the river, m. */
const INLAND_M = 1.5;
/** The bank in use is given up only for one this much nearer to the player, m. */
const KEEP_M = 8;
const LOOK_M = 2;

const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);

/** The dry place nearest to (x, z); `before` is kept while it is nearly as good. */
export function nearestBank(wet: Wet, at: Point, before: Point | null = null): Point | null {
  for (let r = RING_M; r <= FARTHEST_M; r += RING_M) {
    if (before && !wet(before.x, before.z) && distance(before, at) <= r + KEEP_M) return before;
    for (let i = 0; i < DIRECTIONS; i++) {
      const angle = (i / DIRECTIONS) * Math.PI * 2;
      const dx = Math.cos(angle);
      const dz = Math.sin(angle);
      if (wet(at.x + dx * r, at.z + dz * r)) continue;
      const inland = { x: at.x + dx * (r + INLAND_M), z: at.z + dz * (r + INLAND_M) };
      return wet(inland.x, inland.z) ? { x: at.x + dx * r, z: at.z + dz * r } : inland;
    }
  }
  return before;
}

/** True when nothing `wet` (or otherwise in the way) lies on the straight line between the two. */
export function dryLine(wet: Wet, from: Point, to: Point, stepM = LOOK_M): boolean {
  const steps = Math.ceil(distance(from, to) / stepM);
  for (let i = 1; i <= steps; i++) {
    const share = i / steps;
    if (wet(from.x + (to.x - from.x) * share, from.z + (to.z - from.z) * share)) return false;
  }
  return true;
}
