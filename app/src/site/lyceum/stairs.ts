// Two stairwells with half landings, drawn as steps over the walker's ramps.
import { WHITE_PAINT } from './palette';
import type { Pen } from './draw';
import { FLIGHT, FLOORS, ROOF, STAIRS, STOREY, stairRect } from './plan';

const STEPS = 11;
const STONE = { color: [0.78, 0.75, 0.7] as const };
const RISER = { color: [0.62, 0.6, 0.56] as const };
const RAIL = { color: [0.55, 0.36, 0.2] as const };

export function stairs(pen: Pen): void {
  for (const stair of STAIRS) {
    const mid = (stair.u0 + stair.u1) / 2;
    const slab = (u0: number, u1: number, d0: number, d1: number, y: number, thick: number) => {
      const r = stairRect(stair, u0, u1, d0, d1);
      pen.box([r.u0, y - thick, r.v0], [r.u1, y, r.v1], STONE, true);
    };
    slab(stair.u0, stair.u1, FLIGHT.from, FLIGHT.end, 0, 0.02);
    for (let floor = 0; floor < FLOORS; floor++) {
      const y = floor * STOREY;
      slab(stair.u0, stair.u1, 0, FLIGHT.from, y, floor ? 0.25 : 0.02);
      if (floor === FLOORS - 1) continue;
      slab(stair.u0, stair.u1, FLIGHT.to, FLIGHT.end, y + STOREY / 2, 0.22);
      const run = (FLIGHT.to - FLIGHT.from) / STEPS;
      const rise = STOREY / 2 / STEPS;
      for (let i = 0; i < STEPS; i++) {
        const d = FLIGHT.from + i * run;
        slab(stair.u0 + 0.1, mid - 0.1, d, d + run, y + (i + 0.75) * rise, 0.3);
        const back = FLIGHT.to - i * run;
        slab(mid + 0.1, stair.u1 - 0.1, back - run, back, y + STOREY / 2 + (i + 0.75) * rise, 0.3);
        for (const [u, top, at] of [
          [stair.u0 + 0.18, y + (i + 0.75) * rise, d + run / 2],
          [stair.u1 - 0.18, y + STOREY / 2 + (i + 0.75) * rise, back - run / 2],
        ] as const) {
          const r = stairRect(stair, u - 0.03, u + 0.03, at - run / 2, at + run / 2);
          pen.box([r.u0, top + 0.78, r.v0], [r.u1, top + 0.94, r.v1], RAIL, true);
          if (i % 3 === 0)
            pen.box(
              [u - 0.02, top, (r.v0 + r.v1) / 2 - 0.02],
              [u + 0.02, top + 0.85, (r.v0 + r.v1) / 2 + 0.02],
              RISER,
            );
        }
      }
    }
    const r = stairRect(stair, stair.u0, stair.u1, 0, FLIGHT.end);
    pen.level(r.u0, r.u1, r.v0, r.v1, ROOF - 0.05, false, WHITE_PAINT);
  }
}
