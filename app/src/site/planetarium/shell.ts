// Walls, floors, windows, seats and the projector. Everything is round: `turn` 0 is the street
// door, growing to the right of somebody coming in.
import type { Paint, Pen, Vec } from '../police/draw';
import { add, scale } from '../indoor/builder';
import type { Pictures } from './pictures';
import {
  around,
  DOME,
  DOOR_HALF_M,
  DOOR_HEIGHT_M,
  HALL_DOOR_HALF_M,
  PROJECTOR_M,
  RING_HEIGHT_M,
  RING_M,
  SEATS,
  WALL,
} from './plan';

const PAINT = {
  floor: { color: [0.5, 0.46, 0.42], grain: 0.8 },
  wall: { color: [0.86, 0.88, 0.9], grain: 0.5 },
  ceiling: { color: [0.92, 0.92, 0.9] },
  blue: { color: [0.13, 0.25, 0.55], grain: 0.5 },
  frame: { color: [0.94, 0.94, 0.92] },
  // In the hall, whose surfaces keep their brightness after dark: too dim to glow then.
  jamb: { color: [0.52, 0.52, 0.53] },
  glass: { color: [0.62, 0.78, 0.92] },
  lamp: { color: [1, 0.97, 0.88], glow: true },
  carpet: { color: [0.12, 0.15, 0.3], grain: 0.9 },
  hallWall: { color: [0.16, 0.2, 0.42], grain: 0.6 },
  seat: { color: [0.2, 0.3, 0.62], grain: 0.5 },
  metal: { color: [0.3, 0.32, 0.36], gloss: 0.3 },
  dark: { color: [0.06, 0.06, 0.08] },
} satisfies Record<string, Paint>;

const FULL = Math.PI * 2;
const at = (radius: number, turn: number, y: number): Vec => {
  const { u, v } = around(radius, turn);
  return [u, y, -v];
};
/** Out of the middle, level. */
const outOf = (turn: number): Vec => [Math.sin(turn), 0, Math.cos(turn)];
const cells = (radius: number, from: number, to: number): number =>
  Math.max(1, Math.ceil((Math.abs(to - from) * radius) / 0.5));

function shapes({ builder }: Pen) {
  /** An upright curved wall; its picture reads from the side it `looks` to: 1 out, -1 in. */
  const wall = (
    radius: number,
    [from, to]: readonly [number, number],
    [low, high]: readonly [number, number],
    looks: 1 | -1,
    paint: Paint,
  ): void =>
    builder.sheet(
      (s, t) => {
        const turn = looks > 0 ? from + (to - from) * s : to + (from - to) * s;
        return {
          p: at(radius, turn, low + (high - low) * t),
          n: scale(outOf(turn), looks),
          uv: [s, t],
        };
      },
      cells(radius, from, to),
      Math.max(1, Math.ceil((high - low) / 0.8)),
      paint,
    );
  const ring = (inner: number, outer: number, y: number, up: 1 | -1, paint: Paint): void =>
    builder.sheet(
      (s, t) => ({ p: at(inner + (outer - inner) * t, s * FULL, y), n: [0, up, 0] }),
      64,
      Math.max(1, Math.ceil((outer - inner) / 0.8)),
      paint,
    );
  /** A slanted block by its middle and three half edges. */
  const block = (c: Vec, a: Vec, b: Vec, d: Vec, paint: Paint): void => {
    for (const [o, r, u] of [
      [d, a, b],
      [scale(d, -1), scale(a, -1), b],
      [a, scale(d, -1), b],
      [scale(a, -1), d, b],
      [b, a, scale(d, -1)],
    ] as const)
      builder.face(add(add(c, o), scale(add(r, u), -1)), scale(r, 2), scale(u, 2), paint, 2);
  };
  return { wall, ring, block };
}

/** The corridor; its windows are a part of their own, lit by the hour of the day. */
export function corridor(pen: Pen, pictures: Pictures): void {
  const { wall, ring, block } = shapes(pen);
  const top = RING_HEIGHT_M;
  ring(WALL.inner, RING_M + 0.1, 0, 1, PAINT.floor);
  ring(WALL.outer, RING_M + 0.1, top, -1, PAINT.ceiling);
  const door = Math.asin(DOOR_HALF_M / RING_M);
  // The street wall: whole beside the door, elsewhere a band of windows.
  wall(RING_M, [door, WINDOWS.from], [0, top], -1, PAINT.wall);
  wall(RING_M, [WINDOWS.to, FULL - door], [0, top], -1, PAINT.wall);
  wall(RING_M, [WINDOWS.from, WINDOWS.to], [0, WINDOWS.low], -1, PAINT.blue);
  wall(RING_M, [WINDOWS.from, WINDOWS.to], [WINDOWS.high, top], -1, PAINT.wall);
  const step = (WINDOWS.to - WINDOWS.from) / WINDOWS.count;
  for (let i = 0; i <= WINDOWS.count; i++) {
    const turn = WINDOWS.from + i * step;
    const half = 0.07 / RING_M;
    wall(RING_M - 0.05, [turn - half, turn + half], [WINDOWS.low, WINDOWS.high], -1, PAINT.frame);
  }
  wall(
    RING_M - 0.2,
    [WINDOWS.from, WINDOWS.to],
    [WINDOWS.low - 0.05, WINDOWS.low],
    -1,
    PAINT.frame,
  );
  ring(RING_M - 0.2, RING_M, WINDOWS.low, 1, PAINT.frame);
  // The door to the street: closed leaves in a frame.
  wall(RING_M, [-door, door], [DOOR_HEIGHT_M, top], -1, PAINT.wall);
  wall(RING_M + 0.06, [-door, door], [0, DOOR_HEIGHT_M], -1, PAINT.blue);
  wall(RING_M + 0.04, [-0.004, 0.004], [0, DOOR_HEIGHT_M], -1, PAINT.dark);
  const exit = 0.45 / RING_M;
  wall(RING_M - 0.03, [-exit, exit], [2.32, 2.62], -1, art(pictures.exit));
  // The wall of the hall with its open doorway, the sign over it and two charts.
  const gap = Math.asin(HALL_DOOR_HALF_M / WALL.outer);
  wall(WALL.outer, [gap, FULL - gap], [0, top], 1, PAINT.wall);
  wall(WALL.outer, [-gap, gap], [DOOR_HEIGHT_M, top], 1, PAINT.wall);
  const name = 0.75 / WALL.outer;
  wall(WALL.outer + 0.03, [-name, name], [2.32, 2.57], 1, art(pictures.hall));
  for (const [turn, picture] of [
    [0.52, pictures.planets],
    [-0.52, pictures.moon],
  ] as const) {
    const half = 1.2 / WALL.outer;
    wall(WALL.outer + 0.03, [turn - half, turn + half], [0.95, 2.15], 1, art(picture));
  }
  for (let i = 0; i < 10; i++) {
    const turn = ((i + 0.5) / 10) * FULL;
    const along: Vec = [Math.cos(turn), 0, -Math.sin(turn)];
    block(
      at(6.95, turn, top),
      scale(along, 0.5),
      [0, -0.04, 0],
      scale(outOf(turn), 0.14),
      PAINT.lamp,
    );
  }
}

const WINDOWS = { from: 0.42, to: FULL - 0.42, low: 0.85, high: 2.45, count: 18 };
const art = (region: Pictures['hall']): Paint => ({ color: [1, 1, 1], region });

export function windows(pen: Pen): void {
  const { from, to, low, high } = WINDOWS;
  shapes(pen).wall(RING_M, [from, to], [low, high], -1, PAINT.glass);
}

/** All that goes dark with the show. */
export function hall(pen: Pen): void {
  const { wall, ring, block } = shapes(pen);
  const { builder } = pen;
  const gap = Math.asin(HALL_DOOR_HALF_M / WALL.inner);
  ring(0, WALL.inner, 0.004, 1, PAINT.carpet);
  wall(WALL.inner, [gap, FULL - gap], [0, DOME.height], -1, PAINT.hallWall);
  wall(WALL.inner, [-gap, gap], [DOOR_HEIGHT_M, DOME.height], -1, PAINT.hallWall);
  ring(DOME.radius - 0.02, WALL.outer - 0.05, DOME.height, -1, PAINT.metal);
  for (const side of [-1, 1]) {
    const thick = (WALL.outer - WALL.inner) / 2;
    const { u, v } = around((WALL.inner + WALL.outer) / 2, side * gap);
    block(
      [u, DOOR_HEIGHT_M / 2, -v],
      [0.03, 0, 0],
      [0, DOOR_HEIGHT_M / 2, 0],
      [0, 0, thick],
      PAINT.jamb,
    );
  }
  for (const { radius, turn } of SEATS) {
    // The foot of the chair points at the middle of the hall, the head lies back.
    const out = outOf(turn);
    const side: Vec = [Math.cos(turn), 0, -Math.sin(turn)];
    const part = (away: number, y: number, long: Vec, thick: Vec, half: number, paint: Paint) =>
      block(at(radius + away, turn, y), scale(side, half), thick, long, paint);
    part(-0.02, 0.17, scale(out, 0.2), [0, 0.17, 0], 0.2, PAINT.metal);
    part(-0.08, 0.4, scale(out, 0.32), [0, 0.06, 0], 0.3, PAINT.seat);
    const back = add(scale(out, 0.27), [0, 0.32, 0]);
    part(0.42, 0.72, back, add(scale(out, -0.05), [0, 0.045, 0]), 0.3, PAINT.seat);
    for (const arm of [-1, 1])
      block(
        add(at(radius + 0.05, turn, 0.56), scale(side, arm * 0.34)),
        scale(side, 0.035),
        [0, 0.03, 0],
        scale(out, 0.26),
        PAINT.metal,
      );
  }
  const { u, v } = around(0, 0);
  builder.lathe(
    [u, 0, -v],
    [
      [PROJECTOR_M, 0],
      [PROJECTOR_M, 0.75],
      [0.3, 0.8],
      [0.16, 0.82],
      [0.16, 0.95],
    ],
    PAINT.metal,
    20,
  );
  builder.lathe([u, 0, -v], [[0.15, 0.95], [0.11, 1.03], [0, 1.07]], PAINT.dark, 16); // prettier-ignore
}

/** Even light of a low room, a little brighter from above. */
export function lightAt(_zone: string, _p: Vec, n: Vec): [number, number, number] {
  const out = 0.86 + 0.1 * n[1];
  return [out, out * 0.99, out * 0.96];
}
