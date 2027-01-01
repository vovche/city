import { createRoadRules } from '../../src/traffic/road-rules';
import { expect, test } from 'bun:test';
import { createTrafficPath, VISIBLE_RADIUS_M } from '../../src/traffic/traffic-path';
import { BodyTable, LOOK_AHEAD_M } from '../../src/traffic/traffic-bodies';
import { Ribbon, RIBBON_STEP_M } from '../../src/traffic/traffic-ribbon';

function convoy() {
  const path = createTrafficPath(
    {
      terrain: {
        x0: 0,
        z0: 0,
        cell: 5000,
        n: 1,
        heights: [
          [0, 0],
          [0, 0],
        ],
      },
      roads: [
        [
          'residential',
          [
            [0, 0],
            [5000, 0],
          ],
        ],
      ],
    },
    2,
  );
  path.place(0, 0, VISIBLE_RADIUS_M + 1);
  path.place(1, 0, VISIBLE_RADIUS_M - 20);
  const lead = path.cars[0]!,
    following = path.cars[1]!;
  const run = (x: number) => {
    for (let i = 0; i < 240; i++) path.update(1 / 24, { x, z: 0 });
  };
  return { path, lead, following, run };
}

test('a driver stops behind a car frozen just outside the active area', () => {
  const { lead, following, run } = convoy();
  const parked = lead.x;
  run(0);
  expect(lead.active).toBe(false);
  expect(lead.x).toBe(parked);
  expect(lead.x - following.x).toBeGreaterThan((lead.length + following.length) / 2);
  expect(following.currentSpeed).toBe(0);
  const stopped = following.x;
  run(100);
  expect(lead.active).toBe(true);
  expect(following.x).toBeGreaterThan(stopped);
  expect(lead.x - following.x).toBeGreaterThan((lead.length + following.length) / 2);
});

test('a removed car leaves no invisible obstacle at the boundary', () => {
  const { lead, following, run } = convoy();
  lead.absent = true;
  run(100);
  expect(following.x).toBeGreaterThan(lead.x);
});

test('a relocated driver never starts on a crosswalk', () => {
  const terrain = {
    x0: 0,
    z0: 0,
    cell: 5000,
    n: 1,
    heights: [
      [0, 0],
      [0, 0],
    ],
  };
  const roads = [
    [
      'primary',
      [
        [0, 0],
        [1800, 0],
      ],
    ],
  ];
  const path = createTrafficPath({ terrain, roads }, 1);
  const first = path.cars[0]!;
  const viewer = { x: 0, z: 0 };
  path.place(0, 0, 1200);
  const rules = createRoadRules(roads, () => 0, {
    zebras: Array.from({ length: 14 }, (_, i) => [15 + i * 30, 0]),
    signals: [],
  });
  expect(rules.zebras.length).toBeGreaterThan(10);
  path.setRules(rules);
  for (let i = 0; i < 30; i++) path.populate(1 / 30, viewer);
  expect(first.x).toBeGreaterThan(VISIBLE_RADIUS_M);
  // Restoring the open road should make the spare car available again.
  path.setRules(null);
  for (let i = 0; i < 30; i++) path.populate(1 / 30, viewer);
  expect(first.x).toBeLessThan(VISIBLE_RADIUS_M);
});

test('the traffic pool recycles distant cars before they can back up a lane', () => {
  const { path, lead, following } = convoy();
  // One of the two belongs to the local population. The other has
  // reached the far boundary and is surplus to the current view.
  path.place(1, 0, 180);
  path.setLimit(1);

  path.populate(1 / 24, { x: 0, z: 0 });
  expect(lead.absent).toBe(true);
  expect(following.absent).toBe(false);
});

test('look-ahead includes the other car’s half length and excludes the exact radius', () => {
  for (const sign of [-1, 1]) {
    const table = new BodyTable(3);
    const car = { x: 0, z: 0, yaw: (-sign * Math.PI) / 2, length: 4.5, width: 1.9 };
    const ribbon = new Ribbon();
    for (let k = 0; k < 40; k++) ribbon.push(sign * k * RIBBON_STEP_M, 0, sign, 0, 10, 0);
    table.count = 3;
    table.set(0, car);
    table.empty(1);
    const out = { slot: -1, gap: Infinity, speed: 0, shift: 0 };
    const slotAt = (distance: number, z = 0) => {
      table.set(2, { ...car, x: sign * distance, z });
      table.ahead(0, ribbon, car.length / 2, 0, out);
      return out.slot;
    };
    const radius = LOOK_AHEAD_M + car.length / 2;
    expect(slotAt(radius - 0.001)).toBe(2);
    expect(slotAt(radius)).toBe(-1);
    expect(slotAt(radius - 0.001, 1)).toBe(-1);
  }
});

test('a car on a bridge overhead does not stop the street below, a car up a slope does', () => {
  const table = new BodyTable(2);
  const car = { x: 0, y: 0, z: 0, yaw: -Math.PI / 2, length: 4.5, width: 1.9 };
  const ribbon = new Ribbon();
  for (let k = 0; k < 40; k++) ribbon.push(k * RIBBON_STEP_M, 0, 1, 0, 10, 0);
  table.count = 2;
  table.set(0, car);
  const out = { slot: -1, gap: Infinity, speed: 0, shift: 0 };
  const slotAt = (y: number) => {
    table.set(1, { ...car, x: 20, y });
    table.ahead(0, ribbon, car.length / 2, 0, out);
    return out.slot;
  };
  expect(slotAt(25)).toBe(-1);
  expect(slotAt(3)).toBe(1);
});
