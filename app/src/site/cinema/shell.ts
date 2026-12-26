// Floors, walls and ceilings: `front` is foyer and corridor, `hall` the dimmable room.
import type { Paint, Pen } from '../police/draw';
import {
  DEPTH_M,
  DOOR_HALF_M,
  DOOR_U,
  FIRST_ROW_V,
  FOYER_HEIGHT_M,
  floorAt,
  FOYER_OPENING,
  FOYER_V,
  HALL_DOORS,
  HALL_HEIGHT_M,
  HALL_V,
  ROW_PITCH_M,
  ROWS,
  TERRACE_LEAD_M,
  WIDTH_M,
  WALLS,
} from './plan';

export const PAINT = {
  floor: { color: [0.5, 0.42, 0.34], grain: 0.8 },
  carpet: { color: [0.36, 0.09, 0.11], grain: 0.9 },
  riser: { color: [0.2, 0.06, 0.08] },
  wall: { color: [0.88, 0.8, 0.66], grain: 0.5 },
  hallWall: { color: [0.3, 0.13, 0.15], grain: 0.6 },
  ceiling: { color: [0.9, 0.88, 0.82] },
  hallCeiling: { color: [0.14, 0.12, 0.15] },
  wood: { color: [0.42, 0.24, 0.12], grain: 0.7 },
  brass: { color: [0.8, 0.62, 0.24], gloss: 0.6 },
  dark: { color: [0.08, 0.08, 0.09] },
  seat: { color: [0.62, 0.08, 0.1], grain: 0.5 },
  glass: { color: [0.45, 0.62, 0.74], glow: true },
  lamp: { color: [1, 0.95, 0.8], glow: true },
  white: { color: [0.92, 0.92, 0.9] },
} satisfies Record<string, Paint>;

export function frontShell({ box, level }: Pen): void {
  level(0, WIDTH_M, 0, HALL_V, 0, PAINT.floor);
  level(DOOR_U - 1.4, DOOR_U + 1.4, 0.1, HALL_V - 0.2, 0.005, PAINT.carpet);
  level(0, WIDTH_M, 0, HALL_V, FOYER_HEIGHT_M, PAINT.ceiling, false);
  // The side walls and the front, with glazing and the way out.
  box(-0.2, 0, 0, FOYER_HEIGHT_M, 0, HALL_V - 0.1, PAINT.wall);
  box(WIDTH_M, WIDTH_M + 0.2, 0, FOYER_HEIGHT_M, 0, HALL_V - 0.1, PAINT.wall);
  const left = DOOR_U - DOOR_HALF_M;
  const right = DOOR_U + DOOR_HALF_M;
  for (const [u0, u1] of [
    [0, left],
    [right, WIDTH_M],
  ] as const) {
    box(u0, u1, 0, 0.6, -0.25, 0, PAINT.wood);
    box(u0, u1, 0.6, 2.8, -0.25, -0.05, PAINT.glass);
    box(u0, u1, 2.8, FOYER_HEIGHT_M, -0.25, 0, PAINT.wall);
    for (let u = u0; u <= u1; u += 3.19) box(u, u + 0.12, 0.6, 2.8, -0.06, 0.02, PAINT.white);
  }
  box(left, right, 2.6, FOYER_HEIGHT_M, -0.25, 0, PAINT.wall);
  box(left, right, 0, 2.6, -0.3, -0.26, PAINT.glass);
  for (const u of [left, DOOR_U - 0.04, right - 0.08])
    box(u, u + 0.08, 0, 2.6, -0.27, -0.2, PAINT.dark);
  for (const wall of WALLS.filter(w => w.v0 > 1 && w.v0 < HALL_V - 1))
    box(wall.u0, wall.u1, 0, FOYER_HEIGHT_M, wall.v0, wall.v1, PAINT.wall);
  box(
    FOYER_OPENING.from,
    FOYER_OPENING.to,
    2.8,
    FOYER_HEIGHT_M,
    FOYER_V - 0.1,
    FOYER_V + 0.1,
    PAINT.wall,
  );
  // Lamps.
  for (const u of [4, 11, 18.5, 25, 31])
    for (const v of [3, 9])
      level(u - 0.5, u + 0.5, v - 0.25, v + 0.25, FOYER_HEIGHT_M - 0.01, PAINT.lamp, false);
}

export function hallShell({ box, level }: Pen): void {
  const top = HALL_HEIGHT_M;
  // The floor in terraces, each with its riser.
  const edges = [
    HALL_V,
    ...Array.from({ length: ROWS }, (_, i) => FIRST_ROW_V - TERRACE_LEAD_M + i * ROW_PITCH_M),
    DEPTH_M,
  ];
  for (let i = 0; i + 1 < edges.length; i++) {
    const [v0, v1] = [edges[i]!, edges[i + 1]!];
    const y = floorAt((v0 + v1) / 2);
    level(0, WIDTH_M, v0, v1, y, PAINT.carpet);
    if (i > 0) box(0, WIDTH_M, y - 0.02, floorAt(v0 - 0.01), v0 - 0.04, v0, PAINT.riser);
  }
  const low = floorAt(DEPTH_M);
  level(0, WIDTH_M, HALL_V, DEPTH_M, top, PAINT.hallCeiling, false);
  box(-0.2, 0, low, top, HALL_V, DEPTH_M, PAINT.hallWall);
  box(WIDTH_M, WIDTH_M + 0.2, low, top, HALL_V, DEPTH_M, PAINT.hallWall);
  box(0, WIDTH_M, low, top, DEPTH_M, DEPTH_M + 0.2, PAINT.dark);
  for (const wall of WALLS.filter(w => Math.abs(w.v0 + 0.1 - HALL_V) < 0.01))
    box(wall.u0, wall.u1, 0, top, wall.v0, wall.v1, PAINT.hallWall);
  for (const door of HALL_DOORS) {
    box(door.from, door.to, 2.4, top, HALL_V - 0.1, HALL_V + 0.1, PAINT.hallWall);
    // Leaves swung back against the wall, on the corridor's side.
    for (const u of [door.from - 0.85, door.to + 0.02])
      box(u, u + 0.83, 0, 2.4, HALL_V - 0.17, HALL_V - 0.11, PAINT.wood);
  }
}
