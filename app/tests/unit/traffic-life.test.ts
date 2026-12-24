import { describe, expect, test } from 'bun:test';
import { BodyTable } from '../../src/traffic/traffic-bodies';
import { followSpeed } from '../../src/traffic/traffic-driver';
import { createTrafficPath, type TrafficPath } from '../../src/traffic/traffic-path';
import {
  APPEAR_IN_SIGHT_M,
  APPEAR_UNSEEN_M,
  POOL_RADIUS_M,
  WRECK_UNSEEN_S,
  seesPoint,
} from '../../src/traffic/traffic-pool';

const STEP_S = 1 / 60;
const FLAT = {
  x0: -5000,
  z0: -5000,
  cell: 10_000,
  n: 1,
  heights: [
    [0, 0],
    [0, 0],
  ],
};
type Point = [number, number];
const way = (kind: string, ...points: Point[]): [string, Point[]] => [kind, points];

/** Streets every 200 m; the middle ones are main streets. */
function town(): unknown[] {
  const roads: unknown[] = [];
  const at = [-800, -600, -400, -200, 0, 200, 400, 600, 800];
  for (const line of at) {
    const kind = line === 0 ? 'primary' : 'residential';
    roads.push(way(kind, ...at.map((x): Point => [x, line])));
    roads.push(way(kind, ...at.map((z): Point => [line, z])));
  }
  return roads;
}
const townPath = (count: number): TrafficPath =>
  createTrafficPath({ terrain: FLAT, roads: town() }, count);

function overlaps(path: TrafficPath): number {
  const { cars } = path;
  const bodies = new BodyTable(cars.length);
  bodies.count = cars.length;
  cars.forEach((car, i) => (car.active ? bodies.set(i, car) : bodies.empty(i)));
  let found = 0;
  for (let i = 0; i < cars.length; i++)
    for (let k = i + 1; k < cars.length; k++)
      if (cars[i]!.active && cars[k]!.active && bodies.overlap(i, k)) found++;
  return found;
}

describe('drivers', () => {
  test('the following speed falls with the gap and never asks for a stop too late', () => {
    expect(followSpeed(2, 0)).toBe(0);
    expect(followSpeed(10, 0)).toBeLessThan(followSpeed(30, 0));
    expect(followSpeed(10, 5)).toBeLessThan(followSpeed(10, 12));
    // Reaction way and braking way fit into the gap.
    const speed = followSpeed(30, 0);
    expect(speed * 1.1 + (speed * speed) / (2 * 3.2)).toBeLessThan(30);
  });

  test('minutes of a busy town: hardly a touch, nobody is stuck, most cars drive', () => {
    const path = townPath(36);
    const viewer = { x: 0, z: 0, hx: 0, hz: -1 };
    let moving = 0;
    let samples = 0;
    let longest = 0;
    let touching = 0;
    for (let i = 0; i < 240 * 60; i++) {
      path.populate(STEP_S, viewer);
      path.update(STEP_S, viewer);
      if (i % 30) continue;
      touching += overlaps(path);
      for (const car of path.cars) {
        samples++;
        if (car.currentSpeed > 1) moving++;
        longest = Math.max(longest, car.wait);
      }
    }
    expect(touching / (samples / 36)).toBeLessThan(0.01);
    expect(moving / samples).toBeGreaterThan(0.8);
    expect(longest).toBeLessThan(40);
  });

  test('the same seed gives the same ten seconds of traffic', () => {
    const run = (): number[] => {
      const path = townPath(12);
      for (let i = 0; i < 600; i++) {
        path.populate(STEP_S, { x: 0, z: 0 });
        path.update(STEP_S, { x: 0, z: 0 });
      }
      return path.cars.flatMap(car => [car.x, car.z, car.yaw]);
    };
    expect(run()).toEqual(run());
  });

  test('a driver stops behind the standing player and lights the brake lamps', () => {
    // A narrow street: there is no way round.
    const path = createTrafficPath(
      { terrain: FLAT, roads: [way('residential', [0, 0], [400, 0])] },
      1,
    );
    path.place(0, 0, 100);
    const car = path.cars[0]!;
    const player = { x: 160, z: car.z, yaw: -Math.PI / 2, length: 4.5, width: 1.9 };
    let lamps = 0;
    for (let i = 0; i < 14 * 60; i++) {
      path.update(STEP_S, car, null, player);
      lamps = Math.max(lamps, car.brake);
    }
    expect(car.currentSpeed).toBe(0);
    expect(lamps).toBe(1);
    const gap = player.x - player.length / 2 - (car.x + car.length / 2);
    expect(gap).toBeGreaterThan(1.5);
    expect(gap).toBeLessThan(4);
    // Out of patience it turns round instead of waiting for ever.
    for (let i = 0; i < 25 * 60; i++) path.update(STEP_S, car, null, player);
    expect(car.x).toBeLessThan(145);
  });

  test('on a wide street a driver steers round the standing player and back into the lane', () => {
    const path = createTrafficPath({ terrain: FLAT, roads: [way('primary', [0, 0], [600, 0])] }, 1);
    path.place(0, 0, 100);
    const car = path.cars[0]!;
    const lane = car.z;
    const player = { x: 200, z: 0.6, yaw: -Math.PI / 2, length: 4.5, width: 1.9 };
    const bodies = new BodyTable(2);
    bodies.count = 2;
    bodies.set(0, player);
    let aside = 0;
    for (let i = 0; i < 25 * 60; i++) {
      path.update(STEP_S, car, null, player);
      bodies.set(1, car);
      expect(bodies.overlap(0, 1)).toBe(false);
      aside = Math.max(aside, car.z - lane);
    }
    expect(car.x).toBeGreaterThan(260);
    expect(aside).toBeGreaterThan(0.2);
    expect(car.z).toBeCloseTo(lane, 2);
  });

  test('the indicator blinks before a turn and goes out after it', () => {
    const roads = [
      way('primary', [-300, 0], [0, 0], [300, 0]),
      way('residential', [0, 0], [0, 300]),
    ];
    const path = createTrafficPath({ terrain: FLAT, roads }, 1);
    const side = path.graph.edges.findIndex(edge => edge.kind === 'residential');
    path.place(0, side, 150, -1);
    const car = path.cars[0]!;
    path.update(STEP_S, car);
    expect(car.signal).toBe(0);
    let blinked = 0;
    for (let i = 0; i < 40 * 60 && car.x > -80 && car.x < 80; i++) {
      path.update(STEP_S, car);
      if (car.signal !== 0) blinked = car.signal;
    }
    // Coming from +z, right of travel is +x.
    expect(blinked).toBe(Math.sign(car.x));
    expect(car.signal).toBe(0);
  });
});

describe('traffic round the player', () => {
  const nearby = (path: TrafficPath, x: number, z: number): number =>
    path.cars.filter(car => Math.hypot(car.x - x, car.z - z) <= POOL_RADIUS_M && !car.absent)
      .length;

  test('cars follow the player, and never appear or vanish in view', () => {
    const path = townPath(30);
    const viewer = { x: -500, z: 0, hx: 1, hz: 0 };
    for (let i = 0; i < 60; i++) path.populate(STEP_S, viewer);
    expect(nearby(path, viewer.x, viewer.z)).toBeGreaterThan(15);
    for (let i = 0; i < 60 * 60; i++) {
      viewer.x += 15 * STEP_S;
      const before = path.cars.map(car => ({ x: car.x, z: car.z }));
      path.populate(STEP_S, viewer);
      path.cars.forEach((car, k) => {
        const was = before[k]!;
        if (car.x === was.x && car.z === was.z) return;
        const gone = Math.hypot(was.x - viewer.x, was.z - viewer.z);
        expect(gone > POOL_RADIUS_M || !seesPoint(viewer, was.x, was.z)).toBe(true);
        const now = Math.hypot(car.x - viewer.x, car.z - viewer.z);
        // The lane is a few metres beside the spot that was checked.
        const least = seesPoint(viewer, car.x, car.z) ? APPEAR_IN_SIGHT_M : APPEAR_UNSEEN_M;
        expect(now).toBeGreaterThan(least - 25);
      });
      path.update(STEP_S, viewer);
    }
    expect(viewer.x).toBeCloseTo(400, 0);
    expect(nearby(path, viewer.x, viewer.z)).toBeGreaterThan(15);
  });

  test('a lower limit takes cars away behind the player, a higher one brings them back', () => {
    const path = townPath(30);
    const viewer = { x: 0, z: 0, hx: 1, hz: 0 };
    const present = (): number => path.cars.filter(car => !car.absent).length;
    const run = (seconds: number): void => {
      for (let i = 0; i < seconds * 60; i++) {
        viewer.hx = Math.cos(i / 300);
        viewer.hz = Math.sin(i / 300);
        path.populate(STEP_S, viewer);
        path.update(STEP_S, viewer);
      }
    };
    run(5);
    path.setLimit(8);
    run(180);
    expect(present()).toBeLessThan(16);
    path.setLimit(30);
    run(60);
    expect(present()).toBe(30);
  });
});

describe('a crashed car', () => {
  const lonely = (
    collide?: (x: number, z: number, r: number) => { x: number; z: number; hit: boolean },
  ) => {
    const path = createTrafficPath(
      { terrain: FLAT, roads: [way('primary', [0, 0], [2000, 0])] },
      2,
      {
        collide,
      },
    );
    path.place(0, 0, 500);
    path.place(1, 0, 440);
    path.update(STEP_S, { x: 500, z: 0 });
    return path;
  };

  test('slides, spins, comes to rest and keeps its damage', () => {
    const path = lonely();
    const car = path.cars[0]!;
    const { x, yaw } = car;
    path.crash(0, { vx: 12, vz: 4, spin: 3, damage: 0.6 });
    for (let i = 0; i < 6 * 60; i++) path.update(STEP_S, { x: 500, z: 0 });
    expect(car.wrecked).toBe(true);
    expect(car.damage).toBe(0.6);
    expect(car.currentSpeed).toBe(0);
    expect(car.x - x).toBeGreaterThan(5);
    expect(car.x - x).toBeLessThan(30);
    expect(Math.abs(car.yaw - yaw)).toBeGreaterThan(0.5);
    // Bad numbers do not break the simulation.
    path.crash(0, { vx: Number.NaN, vz: 0, spin: Number.POSITIVE_INFINITY, damage: 2 });
    path.update(STEP_S, { x: 500, z: 0 });
    expect(Number.isFinite(car.x + car.z + car.yaw)).toBe(true);
    expect(car.damage).toBe(1);
  });

  test('keeps the place of its dent when it is pushed without damage', () => {
    const path = lonely();
    const car = path.cars[0]!;
    path.crash(0, { vx: 5, vz: 0, spin: 0, damage: 0.5, dentX: 0.6, dentZ: 1.8 });
    path.crash(0, { vx: 1, vz: 0, spin: 0, damage: 0, dentX: -0.6, dentZ: 0 });
    expect([car.damage, car.dentX, car.dentZ]).toEqual([0.5, 0.6, 1.8]);
  });

  test('does not slide into a house', () => {
    const wall = 8;
    const path = lonely((x, z, r) =>
      z + r > wall ? { x, z: wall - r, hit: true } : { x, z, hit: false },
    );
    const car = path.cars[0]!;
    path.crash(0, { vx: 4, vz: 25, spin: 1, damage: 1 });
    for (let i = 0; i < 4 * 60; i++) {
      path.update(STEP_S, { x: 500, z: 0 });
      expect(car.z + car.width / 2).toBeLessThan(wall + 0.05);
    }
  });

  test('stands in the way of the others', () => {
    const path = lonely();
    path.crash(0, { vx: 0, vz: 0, spin: 0.01, damage: 0.4 });
    const [wreck, other] = path.cars as [(typeof path.cars)[0], (typeof path.cars)[0]];
    const bodies = new BodyTable(2);
    bodies.count = 2;
    let slowest = Number.POSITIVE_INFINITY;
    for (let i = 0; i < 12 * 60; i++) {
      path.update(STEP_S, { x: 500, z: 0 });
      slowest = Math.min(slowest, other.currentSpeed);
      bodies.set(0, wreck);
      bodies.set(1, other);
      expect(bodies.overlap(0, 1)).toBe(false);
    }
    expect(slowest).toBeLessThan(9);
  });

  test('is cleared away only after nobody has seen it for a while', () => {
    const path = lonely();
    const car = path.cars[0]!;
    path.crash(0, { vx: 1, vz: 0, spin: 0, damage: 0.8 });
    const viewer = { x: 420, z: 0, hx: 1, hz: 0 };
    const run = (seconds: number): void => {
      for (let i = 0; i < seconds * 60; i++) {
        path.populate(STEP_S, viewer);
        path.update(STEP_S, viewer);
      }
    };
    run(40);
    expect(car.wrecked).toBe(true);
    viewer.hx = -1;
    run(WRECK_UNSEEN_S - 1);
    expect(car.wrecked).toBe(true);
    run(10);
    expect(car.wrecked).toBe(false);
    expect(car.damage).toBe(0);
  });
});
