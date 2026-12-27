import type { MovingBody } from '../drive/impact-geometry';
import { local, offset, type Place, type Point } from './roadside';

export const SEARCH_M = 16;
const SEPARATION_M = 0.86;
const STEP_M = 0.85;
const SPOKES = 16;

export function clearOfTraffic(p: Point, y: number, vehicles: readonly MovingBody[]) {
  return !vehicles.some(({ to, width, length }) => {
    if (Math.abs(y - to.y) > 1.6) return false;
    const { side, ahead } = local(to, p);
    return Math.abs(side) < width / 2 + SEPARATION_M && Math.abs(ahead) < length / 2 + SEPARATION_M;
  });
}

// Traffic can occupy the original spot while the hearing runs. Prefer the
// nearest pavement on this side of the road, then an open verge.
export function releaseSpot(
  from: Place,
  roadYaw: number,
  canStand: (p: Point, pavement: boolean) => boolean,
): Point {
  const head = { ...from, yaw: roadYaw };
  for (const pavement of [true, false]) {
    if (canStand(from, pavement)) return from;
    for (let d = STEP_M; d < SEARCH_M; d += STEP_M) {
      for (let i = 0; i < SPOKES; i++) {
        const a = (i * 2 * Math.PI) / SPOKES;
        const p = offset(head, d * Math.cos(a), d * Math.sin(a));
        if (canStand(p, pavement)) return p;
      }
    }
  }
  return from;
}
