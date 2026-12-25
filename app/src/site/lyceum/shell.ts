// Floors, ceilings, walls, the atrium's balustrades and skylights.
import { wallColor, DADO, TRIM, WHITE_PAINT } from './palette';
import type { Pen, Vec } from './draw';
import type { Pictures } from './pictures';
import {
  CEILING,
  ENTRANCE,
  FLOORS,
  HALL,
  OUTER,
  ROOF,
  ROOM_DEPTH,
  ROOMS,
  STOREY,
  VOID,
  roomLength,
  roomRect,
} from './plan';
import { zoneAt } from './light';
import { WALLS } from './walls';

const DADO_M = 1.1;

export function floors(pen: Pen, pictures: Pictures): void {
  const tiled = { color: [1, 1, 1] as const, region: pictures.tiles };
  const wood = { color: [1, 0.96, 0.92] as const, region: pictures.parquet };
  const gallery = [
    [HALL.u0, HALL.u1, HALL.v0, VOID.v0],
    [HALL.u0, HALL.u1, VOID.v1, HALL.v1],
    [HALL.u0, VOID.u0, VOID.v0, VOID.v1],
    [VOID.u1, HALL.u1, VOID.v0, VOID.v1],
  ] as const;
  pen.level(HALL.u0, HALL.u1, HALL.v0, HALL.v1, 0, true, tiled);
  for (let floor = 1; floor < FLOORS; floor++)
    for (const [u0, u1, v0, v1] of gallery) {
      pen.level(u0, u1, v0, v1, floor * STOREY, true, tiled);
      pen.level(u0, u1, v0, v1, floor * STOREY - (STOREY - CEILING), false, WHITE_PAINT, 3);
    }
  for (const [u0, u1, v0, v1] of gallery)
    pen.level(u0, u1, v0, v1, ROOF - STOREY + CEILING, false, WHITE_PAINT, 3);
  for (const room of ROOMS) {
    const r = roomRect(room, 0, roomLength(room), 0, ROOM_DEPTH);
    const y = room.floor * STOREY;
    pen.level(r.u0, r.u1, r.v0, r.v1, y, true, wood);
    pen.level(r.u0, r.u1, r.v0, r.v1, y + CEILING, false, WHITE_PAINT, 3);
  }
  const { lobby, u, half, passageEnd } = ENTRANCE;
  pen.level(lobby.u0, lobby.u1, lobby.v0, lobby.v1, 0, true, tiled);
  pen.level(lobby.u0, lobby.u1, lobby.v0, lobby.v1, CEILING, false, WHITE_PAINT, 3);
  pen.level(u - half, u + half, passageEnd, OUTER.v0, 0, true, tiled);
  pen.level(u - half, u + half, passageEnd, OUTER.v0, 2.5, false, WHITE_PAINT);
  // The ring between the atrium's opening in the ceiling and the roof.
  for (let floor = 1; floor <= FLOORS; floor++) {
    const y = floor * STOREY - (STOREY - CEILING);
    const top = floor === FLOORS ? ROOF : floor * STOREY;
    const h = top - y;
    const middle = y + h / 2;
    const w = VOID.u1 - VOID.u0;
    const d = VOID.v1 - VOID.v0;
    const cu = (VOID.u0 + VOID.u1) / 2;
    const cv = (VOID.v0 + VOID.v1) / 2;
    pen.panel([cu, middle, VOID.v0], [0, 0, 1], w, h, TRIM);
    pen.panel([cu, middle, VOID.v1], [0, 0, -1], w, h, TRIM);
    pen.panel([VOID.u0, middle, cv], [1, 0, 0], d, h, TRIM);
    pen.panel([VOID.u1, middle, cv], [-1, 0, 0], d, h, TRIM);
  }
}

/** A roof of 4 × 8 skylights over the atrium, as many as the outside model shows. */
export function roof(pen: Pen): void {
  pen.level(VOID.u0, VOID.u1, VOID.v0, VOID.v1, ROOF, false, WHITE_PAINT, 4);
  const glass = { color: [0.78, 0.9, 1] as const, glow: true };
  const frame = { color: [0.55, 0.6, 0.65] as const, glow: true };
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 8; j++) {
      const u = VOID.u0 + 2.6 + i * 5.45;
      const v = VOID.v0 + 1.6 + j * 3.05;
      pen.level(u - 1, u + 1, v - 1, v + 1, ROOF - 0.02, false, frame);
      pen.level(u - 0.85, u + 0.85, v - 0.85, v + 0.85, ROOF - 0.03, false, glass);
    }
}

export function railings(pen: Pen): void {
  const paint = { color: [0.16, 0.45, 0.3] as const };
  const wood = { color: [0.55, 0.36, 0.2] as const };
  for (let floor = 1; floor < FLOORS; floor++) {
    const y = floor * STOREY;
    const post = (u: number, v: number): void =>
      pen.box([u - 0.025, y, v - 0.025], [u + 0.025, y + 1, v + 0.025], paint);
    for (let u = VOID.u0; u <= VOID.u1 + 0.01; u += (VOID.u1 - VOID.u0) / 40)
      for (const v of [VOID.v0, VOID.v1]) post(u, v);
    for (let v = VOID.v0; v <= VOID.v1 + 0.01; v += (VOID.v1 - VOID.v0) / 46)
      for (const u of [VOID.u0, VOID.u1]) post(u, v);
    const rail = (u0: number, u1: number, v0: number, v1: number): void =>
      pen.box([u0, y + 1, v0], [u1, y + 1.08, v1], wood, true);
    for (const v of [VOID.v0, VOID.v1]) rail(VOID.u0, VOID.u1, v - 0.05, v + 0.05);
    for (const u of [VOID.u0, VOID.u1]) rail(u - 0.05, u + 0.05, VOID.v0, VOID.v1);
  }
}

/** The four upright faces of every wall, each in the colour of the room it looks into. */
export function walls(pen: Pen): void {
  const done = new Set<string>();
  for (const w of WALLS) {
    const key = [w.u0, w.u1, w.v0, w.v1, w.y0, w.y1].map(x => x.toFixed(2)).join();
    if (done.has(key)) continue;
    done.add(key);
    const du = w.u1 - w.u0;
    const dv = w.v1 - w.v0;
    const sides: [Vec, number][] = [
      [[0, 0, -1], du],
      [[0, 0, 1], du],
      [[-1, 0, 0], dv],
      [[1, 0, 0], dv],
    ];
    for (const [n, width] of sides) {
      const u = n[0] ? (n[0] < 0 ? w.u0 : w.u1) : (w.u0 + w.u1) / 2;
      const v = n[2] ? (n[2] < 0 ? w.v0 : w.v1) : (w.v0 + w.v1) / 2;
      // Storey by storey: tall stair walls change their room on the way up.
      for (let y0 = w.y0; y0 < w.y1 - 0.01;) {
        const floor = Math.floor((y0 + 0.01) / STOREY);
        const y1 = Math.min(w.y1, (floor + 1) * STOREY);
        const color = wallColor(zoneAt(u + n[0] * 0.3, y0, v + n[2] * 0.3));
        const split = floor * STOREY + DADO_M;
        const part = (a: number, b: number, paint: { color: readonly [number, number, number] }) =>
          b > a + 0.01 && pen.panel([u, (a + b) / 2, v], n, width, b - a, paint);
        part(y0, Math.min(y1, split), { color: DADO(color) });
        part(Math.max(y0, split), y1, { color });
        y0 = y1;
      }
    }
    // Lintels show their underside.
    if (w.y0 % STOREY > 2) pen.level(w.u0, w.u1, w.v0, w.v1, w.y0, false, WHITE_PAINT);
  }
}
