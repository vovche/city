// Floors, ceiling, walls, bars and windows of the station.
import type { Paint, Pen } from './draw';
import type { Pictures } from './pictures';
import {
  BARS_V,
  CELL_DOOR,
  CELL_WIDTH_M,
  CELLS,
  DEPTH_M,
  DOOR_HALF_M,
  DOOR_U,
  HEIGHT_M,
  WIDTH_M,
  WALLS,
} from './plan';

export const PAINT = {
  floor: { color: [0.55, 0.52, 0.47], grain: 0.8 },
  cellFloor: { color: [0.42, 0.42, 0.43], grain: 0.9 },
  wall: { color: [0.86, 0.86, 0.8], grain: 0.6 },
  dado: { color: [0.36, 0.5, 0.56], grain: 0.4 },
  ceiling: { color: [0.92, 0.92, 0.9] },
  steel: { color: [0.3, 0.33, 0.38], gloss: 0.5 },
  wood: { color: [0.6, 0.42, 0.26], grain: 0.6 },
  dark: { color: [0.16, 0.17, 0.2] },
  lamp: { color: [1, 0.96, 0.82], glow: true },
  sky: { color: [0.62, 0.8, 0.98], glow: true },
  doorFrame: { color: [0.93, 0.68, 0.1] },
  lockRed: { color: [1, 0.12, 0.08], glow: true },
  lockGreen: { color: [0.15, 1, 0.3], glow: true },
} as const satisfies Record<string, Paint>;

const DADO_M = 1.2;
const BAR_EVERY_M = 0.16;
const BAR_M = 0.022;
export const BAR_TOP_M = 2.3;

/** The upright rods of a stretch of bars along `u`. */
export function bars(pen: Pen, u0: number, u1: number, v: number): void {
  for (let u = u0 + BAR_EVERY_M / 2; u < u1; u += BAR_EVERY_M)
    pen.box(u - BAR_M, u + BAR_M, 0, BAR_TOP_M, v - BAR_M, v + BAR_M, PAINT.steel);
  for (const y of [0.1, 1.1, BAR_TOP_M - 0.05])
    pen.box(u0, u1, y, y + 0.05, v - 0.03, v + 0.03, PAINT.steel);
}

export function shell(pen: Pen, pictures: Pictures): void {
  pen.level(0, WIDTH_M, 0, BARS_V, 0, PAINT.floor);
  pen.level(0, WIDTH_M, BARS_V, DEPTH_M, 0, PAINT.cellFloor);
  pen.level(-0.1, WIDTH_M + 0.1, -0.25, DEPTH_M + 0.1, HEIGHT_M, PAINT.ceiling, false);
  // The step outside the door, seen through it.
  pen.level(DOOR_U - 1.5, DOOR_U + 1.5, -1.6, 0, -0.01, PAINT.cellFloor);
  for (const wall of WALLS) {
    pen.box(wall.u0, wall.u1, 0, DADO_M, wall.v0, wall.v1, PAINT.dado);
    pen.box(wall.u0, wall.u1, DADO_M, HEIGHT_M, wall.v0, wall.v1, PAINT.wall);
  }
  // Over the doors.
  pen.box(DOOR_U - DOOR_HALF_M, DOOR_U + DOOR_HALF_M, 2.3, HEIGHT_M, -0.25, 0, PAINT.wall);
  pen.box(13.9, 14.1, 2.2, HEIGHT_M, 3.4, 4.6, PAINT.wall);
  pen.box(14.5, 15.7, 2.2, HEIGHT_M, 4.9, 5.1, PAINT.wall);
  for (let i = 0; i < CELLS; i++) {
    const u = i * CELL_WIDTH_M;
    bars(pen, u, u + CELL_DOOR.from, BARS_V);
    bars(pen, u + CELL_DOOR.to, u + CELL_WIDTH_M, BARS_V);
    pen.box(u, u + CELL_WIDTH_M, BAR_TOP_M, HEIGHT_M, BARS_V - 0.05, BARS_V + 0.05, PAINT.wall);
    pen.plate(u + 1.3, 2.62, BARS_V - 0.06, 'front', 0.8, 0.27, {
      color: [1, 1, 1],
      region: pictures.cells[i]!,
    });
    window(pen, u + 1.9, DEPTH_M);
  }
  // Windows of the front, beside the door.
  for (const u of [6.3, 13, 17.4, 18.9]) {
    pen.plate(u, 1.85, 0.005, 'back', 1.1, 1, PAINT.sky);
    pen.box(u - 0.6, u + 0.6, 1.28, 1.35, 0, 0.12, PAINT.wood);
    for (const du of [-0.28, 0, 0.28])
      pen.box(u + du - 0.015, u + du + 0.015, 1.35, 2.35, 0.02, 0.05, PAINT.steel);
  }
  for (const [u, v] of [
    [7.5, 2.5],
    [11, 2.5],
    [16.5, 2.5],
    [3, 5.9],
    [9, 5.9],
    [15, 5.9],
    [2, 8.6],
    [6, 8.6],
    [10, 8.6],
    [14, 8.6],
    [18, 8.6],
  ] as const)
    pen.box(u - 0.35, u + 0.35, HEIGHT_M - 0.05, HEIGHT_M - 0.01, v - 0.12, v + 0.12, PAINT.lamp);
}

/** A small high window with bars in a back wall. */
function window(pen: Pen, u: number, v: number): void {
  pen.plate(u, 2.3, v - 0.005, 'front', 0.8, 0.5, PAINT.sky);
  pen.box(u - 0.45, u + 0.45, 2.0, 2.05, v - 0.1, v, PAINT.wall);
  for (const du of [-0.2, 0, 0.2])
    pen.box(u + du - 0.015, u + du + 0.015, 2.05, 2.55, v - 0.06, v - 0.03, PAINT.steel);
}
