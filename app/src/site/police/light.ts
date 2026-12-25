// Ceiling lamps and daylight of the station, computed once per vertex when it is built.
import type { Vec } from '../indoor/builder';
import { DOOR_U } from './plan';

const LAMPS: readonly (readonly [number, number, number, number])[] = [
  // u, v, height, power
  [7.5, 2.5, 2.85, 4],
  [11, 2.5, 2.85, 4],
  [DOOR_U, 0.6, 2.2, 2],
  [16, 2.5, 2.85, 3.5],
  [18.5, 2.5, 2.85, 3],
  [3, 5.9, 2.85, 2.5],
  [9, 5.9, 2.85, 2.5],
  [15, 5.9, 2.85, 2.5],
  [2, 8.6, 2.85, 2],
  [6, 8.6, 2.85, 2],
  [10, 8.6, 2.85, 2],
  [14, 8.6, 2.85, 2],
  [18, 8.6, 2.85, 3],
  // Daylight of the small windows at the back.
  ...[1.9, 5.9, 9.9, 13.9].map(u => [u, 10.3, 2.3, 1.6] as const),
];

/** `p` is (u, height, -v), as in the mesh. */
export function lightAt(_zone: string, p: Vec, n: Vec): [number, number, number] {
  const [u, y] = p;
  let sum = 0;
  for (const [lu, lv, ly, power] of LAMPS) {
    const dx = lu - u;
    const dy = ly - y;
    const toZ = -lv - p[2];
    const distance = Math.hypot(dx, dy, toZ) || 1;
    const facing = Math.max(0, (n[0] * dx + n[1] * dy + n[2] * toZ) / distance) * 0.7 + 0.3;
    sum += (facing * power) / (3 + distance * distance * distance * 0.6);
  }
  const shade = y < 0.6 ? 0.85 + 0.25 * y : 1;
  const out = (0.46 + 0.07 * n[1] + Math.min(0.55, sum * 0.55)) * shade;
  return [out, out, out * 0.99];
}
