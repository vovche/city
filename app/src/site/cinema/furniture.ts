// Counters, benches, posters and signs of the front rooms; seats and the projector of the hall.
import type { Pen } from '../police/draw';
import type { Pictures } from './pictures';
import {
  BENCHES,
  DOOR_U,
  floorAt,
  FOYER_V,
  HALL_DOORS,
  HALL_HEIGHT_M,
  HALL_V,
  SCREEN,
  SEATS,
  SNACKS,
  TICKETS,
  WIDTH_M,
  type Rect,
} from './plan';
import { PAINT } from './shell';

export function frontFurniture({ box, plate }: Pen, pictures: Pictures): void {
  const counter = ({ u0, u1, v0, v1 }: Rect): void => {
    box(u0, u1, 0, 1.05, v0, v1, PAINT.wood);
    box(u0 - 0.05, u1 + 0.05, 1.05, 1.12, v0 - 0.05, v1 + 0.05, PAINT.brass);
  };
  counter(TICKETS);
  counter(SNACKS);
  // The till and the glass of the ticket desk; bottles, cups and popcorn of the snack bar.
  box(TICKETS.u0 + 1, TICKETS.u0 + 1.5, 1.12, 1.4, 4.7, 5, PAINT.dark);
  box(SNACKS.u0 + 0.4, SNACKS.u0 + 1.2, 1.12, 1.9, 4.6, 5.1, PAINT.seat);
  box(SNACKS.u0 + 0.45, SNACKS.u0 + 1.15, 1.3, 1.7, 4.58, 4.6, PAINT.lamp);
  for (let i = 0; i < 8; i++) {
    const u = SNACKS.u0 + 2 + i * 0.3;
    box(u, u + 0.16, 1.12, 1.35 + (i % 3) * 0.06, 4.7, 4.86, i % 2 ? PAINT.white : PAINT.seat);
  }
  const hang = (u: number, v: number, name: 'tickets' | 'snacks'): void => {
    box(u - 1.25, u + 1.25, 2.55, 3.15, v, v + 0.06, PAINT.dark);
    plate(u, 2.85, v - 0.01, 'front', 2.4, 0.56, {
      color: [1, 1, 1],
      region: pictures[name],
      glow: true,
    });
  };
  hang((TICKETS.u0 + TICKETS.u1) / 2, 4.8, 'tickets');
  hang((SNACKS.u0 + SNACKS.u1) / 2, 4.8, 'snacks');
  for (const bench of BENCHES) {
    box(bench.u0, bench.u1, 0.38, 0.48, bench.v0, bench.v1, PAINT.seat);
    for (const u of [bench.u0 + 0.1, bench.u1 - 0.2])
      box(u, u + 0.1, 0, 0.38, bench.v0 + 0.1, bench.v1 - 0.1, PAINT.brass);
  }
  const art = (region: Pictures['poster']) => ({ color: [1, 1, 1] as const, region, glow: true });
  // Posters on the wall one faces coming in and on the corridor's.
  for (const u of [2.8, 7.6, 24.4, 29.8]) {
    box(u - 1.55, u + 1.55, 0.85, 3.05, FOYER_V - 0.15, FOYER_V - 0.1, PAINT.brass);
    plate(u, 1.95, FOYER_V - 0.16, 'front', 3, 2.06, art(pictures.poster));
  }
  for (const u of [7, 16.85, 26.7])
    plate(u, 1.8, HALL_V - 0.11, 'front', 2.8, 1.92, art(pictures.poster));
  plate((13.8 + 20) / 2, 3.2, FOYER_V - 0.11, 'front', 4.4, 0.73, art(pictures.name));
  for (const door of HALL_DOORS)
    plate((door.from + door.to) / 2, 2.8, HALL_V - 0.11, 'front', 2.2, 0.55, art(pictures.hall));
  plate(DOOR_U, 2.85, 0.02, 'back', 1.2, 0.4, art(pictures.exit));
}

export function hallFurniture({ box, plate }: Pen, pictures: Pictures): void {
  for (const seat of SEATS) {
    const y = floorAt(seat.v);
    box(seat.u - 0.3, seat.u + 0.3, y + 0.34, y + 0.46, seat.v - 0.2, seat.v + 0.24, PAINT.seat);
    box(seat.u - 0.3, seat.u + 0.3, y + 0.46, y + 0.98, seat.v - 0.3, seat.v - 0.18, PAINT.seat);
    box(seat.u - 0.37, seat.u - 0.31, y, y + 0.66, seat.v - 0.24, seat.v + 0.2, PAINT.dark);
  }
  // The black surround of the screen.
  const { u, v, width, height, bottom } = SCREEN;
  const low = floorAt(v);
  box(
    u - width / 2 - 0.25,
    u + width / 2 + 0.25,
    bottom - 0.25,
    bottom,
    v - 0.05,
    v + 0.1,
    PAINT.dark,
  );
  box(
    u - width / 2 - 0.25,
    u + width / 2 + 0.25,
    bottom + height,
    bottom + height + 0.25,
    v - 0.05,
    v + 0.1,
    PAINT.dark,
  );
  for (const side of [-1, 1]) {
    const edge = u + (side * width) / 2;
    box(
      Math.min(edge, edge + side * 0.25),
      Math.max(edge, edge + side * 0.25),
      bottom,
      bottom + height,
      v - 0.05,
      v + 0.1,
      PAINT.dark,
    );
    // Curtains to the side walls.
    for (let x = edge + side * 0.4; x > 0.3 && x < WIDTH_M - 0.3; x += side * 0.55)
      box(x - 0.22, x + 0.22, low, HALL_HEIGHT_M - 0.1, v - 0.25, v - 0.05, PAINT.seat);
  }
  // The window of the projection booth.
  box(u - 0.5, u + 0.5, 4.4, 5, HALL_V + 0.1, HALL_V + 0.16, PAINT.dark);
  box(u - 0.18, u + 0.18, 4.55, 4.85, HALL_V + 0.16, HALL_V + 0.18, PAINT.lamp);
  plate(8, 3.4, HALL_V + 0.11, 'back', 4, 0.75, { color: [0.8, 0.8, 0.8], region: pictures.quiet });
  for (const side of [0.11, WIDTH_M - 0.11])
    plate(side, 2.8, HALL_V + 1.2, side < 1 ? 'right' : 'left', 1.1, 0.37, {
      color: [1, 1, 1],
      region: pictures.exit,
      glow: true,
    });
}

/** The light of the projector: four faint sheets from the booth to the screen's edges. */
export function beam({ builder }: Pen, pictures: Pictures): void {
  const from = [SCREEN.u, 4.7, -(HALL_V + 0.2)] as const;
  const { width, height, bottom } = SCREEN;
  const at = (du: number, dy: number) =>
    [
      SCREEN.u + (du * width) / 2,
      bottom + height / 2 + (dy * height) / 2,
      -(SCREEN.v - 0.1),
    ] as const;
  const corners = [at(-1, 1), at(1, 1), at(1, -1), at(-1, -1)];
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % 4]!;
    builder.sheet(
      (s, t) => ({
        p: [
          from[0] + (a[0] + (b[0] - a[0]) * s - from[0]) * t,
          from[1] + (a[1] + (b[1] - a[1]) * s - from[1]) * t,
          from[2] + (a[2] + (b[2] - a[2]) * s - from[2]) * t,
        ],
        n: [0, 1, 0],
        uv: [s, t],
      }),
      1,
      4,
      { color: [0.045, 0.055, 0.075], region: pictures.beam, glow: true },
    );
  });
}
