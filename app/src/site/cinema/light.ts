// Ceiling lamps of the cinema, computed once per vertex when it is built.
import type { Vec } from '../indoor/builder';
import { FOYER_V, HALL_V } from './plan';

const FOYER_LAMPS: readonly (readonly [number, number, number])[] = [4, 11, 18.5, 25, 31].flatMap(
  u => [[u, 3, 3.3] as const, [u, 9, 3.3] as const],
);
const HALL_LAMPS: readonly (readonly [number, number, number])[] = [2, 16.8, 31.7].flatMap(u =>
  [13, 19, 25].map(v => [u, v, 7] as const),
);

/** `p` is (u, height, -v), as in the mesh. */
export function lightAt(_zone: string, p: Vec, n: Vec): [number, number, number] {
  const hall = -p[2] > (FOYER_V + HALL_V) / 2 + 1.6;
  let sum = 0;
  for (const [u, v, y] of hall ? HALL_LAMPS : FOYER_LAMPS) {
    const dx = u - p[0];
    const dy = y - p[1];
    const dz = -v - p[2];
    const d = Math.hypot(dx, dy, dz) || 1;
    const facing = Math.max(0, (n[0] * dx + n[1] * dy + n[2] * dz) / d) * 0.7 + 0.3;
    sum += facing / (3 + d * d * 0.5);
  }
  const out = (hall ? 0.42 : 0.5) + 0.07 * n[1] + Math.min(0.5, sum * 0.9);
  return [out, out * 0.98, out * 0.95];
}
