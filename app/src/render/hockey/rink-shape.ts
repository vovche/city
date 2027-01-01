// The outline of the rink and what stands round it, in metres from its middle: x along the ice,
// z across it to the benches. Shared by the drawing, the walls and the seats. Pure.
import { RINK } from '../../game/hockey';

export interface EdgePoint {
  x: number;
  z: number;
  /** Outwards from the ice. */
  nx: number;
  nz: number;
}
const CORNER_STEPS = 9;
const STRAIGHT_M = 2.6;

/** Points round the ice, counter-clockwise from above, `out` metres outside its edge. */
export function rinkEdge(out = 0): EdgePoint[] {
  const { halfX, halfZ, corner } = RINK;
  const points: EdgePoint[] = [];
  const turn = (cx: number, cz: number, from: number): void => {
    for (let i = 0; i <= CORNER_STEPS; i++) {
      const a = from + ((Math.PI / 2) * i) / CORNER_STEPS;
      const [nx, nz] = [Math.cos(a), Math.sin(a)];
      points.push({ x: cx + nx * (corner + out), z: cz + nz * (corner + out), nx, nz });
    }
  };
  const [x, z] = [halfX - corner, halfZ - corner];
  const ways = [
    [x, z, 0],
    [-x, z, Math.PI / 2],
    [-x, -z, Math.PI],
    [x, -z, 1.5 * Math.PI],
  ] as const;
  ways.forEach(([cx, cz, from], i) => {
    turn(cx, cz, from);
    const a = points.at(-1)!;
    const [nextX, nextZ, nextFrom] = ways[(i + 1) % 4]!;
    const [nx, nz] = [Math.cos(nextFrom), Math.sin(nextFrom)];
    const b = { x: nextX + nx * (corner + out), z: nextZ + nz * (corner + out) };
    const count = Math.round(Math.hypot(b.x - a.x, b.z - a.z) / STRAIGHT_M);
    for (let k = 1; k < count; k++)
      points.push({
        x: a.x + ((b.x - a.x) * k) / count,
        z: a.z + ((b.z - a.z) * k) / count,
        nx,
        nz,
      });
  });
  return points;
}

/** Inside the boards. */
export function onRink(x: number, z: number, out = 0): boolean {
  const { halfX, halfZ, corner } = RINK;
  const dx = Math.abs(x) - (halfX - corner);
  const dz = Math.abs(z) - (halfZ - corner);
  if (dx > 0 && dz > 0) return Math.hypot(dx, dz) < corner + out;
  return dx < corner + out && dz < corner + out;
}

/** Height of the ice over the foot of the football goal: over every bump of the pitch, m. */
export const ICE_Y = 0.2;
export const BOARD_M = 1.07;
/** Half of the boards' thickness, m. */
export const BOARD_HALF = 0.06;
/** Where the players of a team sit, and the penalty boxes across the ice. */
export const BENCH = { x: 6, half: 5.4, z: RINK.halfZ + 1.15, seats: 19 } as const;
export const PENALTY = { x: 3.4, half: 1.3, z: -(RINK.halfZ + 1.05) } as const;
/** The doors in the boards: to a bench and to a penalty box. */
export const DOOR = { bench: 4.6, penalty: PENALTY.x, half: 0.6 } as const;
/** The cabins beside the benches where the teams change: the middle and a half of each side. */
export const CABIN = { x: 13.6, z: RINK.halfZ + 2, halfX: 1.7, halfZ: 1.25, high: 2.5 } as const;
/** The low stands by the boards: the middle of the first row, then how deep and high a row is. */
export const TERRACE = {
  from: RINK.halfZ + 4.6,
  half: 19,
  rows: 4,
  step: 0.9,
  rise: 0.42,
} as const;
export const terraceTop = (row: number): number => 0.3 + row * TERRACE.rise;

/** The hosts are at −x, by the goal they start from. */
export const sideOf = (team: number): number => (team === 1 ? 1 : -1);

/** Stretches of a long side between `from` and `to` without the doors of that side. */
export function betweenDoors(side: number, from: number, to: number): [number, number][] {
  const door = side > 0 ? DOOR.bench : DOOR.penalty;
  let parts: [number, number][] = [[from, to]];
  for (const x of [-door, door])
    parts = parts.flatMap(([a, b]): [number, number][] => [
      [a, Math.min(b, x - DOOR.half)],
      [Math.max(a, x + DOOR.half), b],
    ]);
  return parts.filter(([a, b]) => b - a > 0.01);
}
