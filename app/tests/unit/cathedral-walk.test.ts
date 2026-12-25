// The cathedral's plan, walked by its real walker: a flood fill from each door must reach every
// accessible area and every other door, and must never pass the altar rail or a pier.
import { describe, expect, test } from 'bun:test';
import {
  DOORS,
  NAVE_U,
  RAIL_HALF,
  RAIL_U,
  doorFromStreet,
  doorOut,
  insideOf,
  streetOf,
  toLocal,
  walkable,
  yawOf,
  type Point,
} from '../../src/site/cathedral/plan';
import { BODY_RADIUS, createCathedralWalker } from '../../src/site/cathedral/walker';

const CELL = 0.25;

function flood(start: Point): Point[] {
  const walker = createCathedralWalker(0);
  const key = (p: Point): string => `${Math.round(p.u / CELL)},${Math.round(p.v / CELL)}`;
  const yaws = [yawOf(1, 0), yawOf(-1, 0), yawOf(0, 1), yawOf(0, -1)];
  const seen = new Set([key(start)]);
  const found = [start];
  for (let at = 0; at < found.length; at++) {
    const from = found[at]!;
    for (const yaw of yaws) {
      walker.place(from.u, from.v, yaw);
      let state = walker.get();
      // Two 30 Hz ticks and a bit make one cell at the walking speed.
      for (const dt of [1 / 30, 1 / 30, CELL / 2.8 - 2 / 30])
        state = walker.step({ seq: 1, forward: 1, strafe: 0, yaw, buttons: 0 }, dt);
      const next = toLocal(state.x, state.z);
      if (Math.abs(next.u) > 30 || Math.abs(next.v) > 18) continue;
      if (seen.has(key(next))) continue;
      seen.add(key(next));
      found.push(next);
    }
  }
  return found;
}

const AREAS: Record<string, Point> = {
  'west passage': { u: -25, v: 0 },
  narthex: { u: -18, v: 0 },
  'narthex corner': { u: -21, v: 3.2 },
  'under the dome': { u: 0, v: 0 },
  'before the iconostasis': { u: 8.3, v: 1.5 },
  'north door': { u: 0, v: -13 },
  'south door': { u: 0, v: 13 },
  'north-west corner': { u: -9.3, v: -8.6 },
  'north-east corner': { u: 9.3, v: -7.8 },
  'south-west corner': { u: -9.5, v: 6 },
  'south-east corner': { u: 9, v: 8 },
  'behind a pier, by the kiot': { u: 10.8, v: -7 },
  'side aisle': { u: -5.5, v: 9.5 },
};

describe('walking the cathedral', () => {
  for (const door of DOORS) {
    test(`from the ${door.id} door every area and every way out is reachable`, () => {
      const found = flood(insideOf(door));
      for (const [name, spot] of Object.entries(AREAS))
        expect(
          found.some(p => Math.hypot(p.u - spot.u, p.v - spot.v) < 0.4),
          name,
        ).toBe(true);
      for (const other of DOORS)
        expect(
          found.some(p => doorOut(p.u, p.v)?.id === other.id),
          `out by ${other.id}`,
        ).toBe(true);
      // Nobody reaches the altar, and nobody leaves the building but by a door.
      expect(
        found.some(
          p => p.u > RAIL_U - BODY_RADIUS + 0.05 && Math.abs(p.v) < RAIL_HALF && p.u <= NAVE_U,
        ),
      ).toBe(false);
      expect(found.every(p => walkable(p.u, p.v, BODY_RADIUS - 0.01))).toBe(true);
    }, 30_000);
  }

  test('a door takes the walker in only from outside and facing it; the way out is clear of it', () => {
    for (const door of DOORS) {
      const street = streetOf(door);
      const inward = street.yaw + Math.PI;
      expect(doorFromStreet(street.x, street.z, inward)).toBeNull();
      const step = { x: -Math.sin(inward) * 3.8, z: -Math.cos(inward) * 3.8 };
      const close = { x: street.x + step.x, z: street.z + step.z };
      expect(doorFromStreet(close.x, close.z, inward)?.id).toBe(door.id);
      expect(doorFromStreet(close.x, close.z, street.yaw)).toBeNull();
    }
  });
});
