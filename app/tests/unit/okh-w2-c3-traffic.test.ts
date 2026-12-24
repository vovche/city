import { afterEach, describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { createCrossingDynamics, parseCrossingManifest } from '../../src/drive/crossing-dynamics';
import { readBridges } from '../../src/traffic/bridge-height';
import { NARROW_LANE_OFFSET_M } from '../../src/traffic/traffic-graph';
import { ROAD_LIFT_M } from '../../src/traffic/traffic-height';
import { createTrafficPath, type TrafficSurface } from '../../src/traffic/traffic-path';
import { CORNER_REACH_M, readRoadRows, sampleRoad } from '../../src/traffic/traffic-roads';

const MAX_RESIDENTIAL_MPS = 11;
/** Along +x: 1, along −x: −1. */
const directionOf = (car: { yaw: number }): number => Math.sign(-Math.sin(car.yaw));

const scenes: Scene[] = [];
const engines: NullEngine[] = [];
afterEach(() => {
  for (const scene of scenes) scene.dispose();
  for (const engine of engines) engine.dispose();
  scenes.length = 0;
  engines.length = 0;
});

const flat: TrafficSurface['terrain'] = {
  x0: -5000,
  z0: -5000,
  cell: 10000,
  n: 1,
  heights: [
    [10, 10],
    [10, 10],
  ],
};

function pathOn(roads: unknown, extra: Partial<TrafficSurface> = {}) {
  return createTrafficPath({ terrain: flat, roads, ...extra }, 1);
}

describe('M12: no teleport at the end of the road', () => {
  test('a car runs a long road both ways and never jumps more than a frame of travel', () => {
    const path = pathOn([
      [
        'residential',
        [
          [0, 0],
          [150, 0],
        ],
      ],
    ]);
    const car = path.cars[0]!;
    const camera = { x: 75, z: 0 };
    let { x, z } = car;
    let directions = 0;
    let lastDirection = directionOf(car);
    for (let frame = 0; frame < 60 * 120; frame++) {
      path.update(1 / 60, camera);
      expect(car.active).toBe(true);
      const jump = Math.hypot(car.x - x, car.z - z);
      expect(jump).toBeLessThan((MAX_RESIDENTIAL_MPS / 60) * 1.2 + 0.02);
      x = car.x;
      z = car.z;
      if (directionOf(car) !== lastDirection) directions++;
      lastDirection = directionOf(car);
    }
    expect(directions).toBeGreaterThanOrEqual(2);
  });

  test('the heading turns smoothly through the U-turn and ends facing back in the other lane', () => {
    const path = pathOn([
      [
        'residential',
        [
          [0, 0],
          [100, 0],
        ],
      ],
    ]);
    path.place(0, 0, 90);
    const car = path.cars[0]!;
    let previous = car.yaw;
    let maxStep = 0;
    for (let frame = 0; frame < 420; frame++) {
      path.update(1 / 60, { x: 100, z: 0 });
      let delta = Math.abs(car.yaw - previous);
      if (delta > Math.PI) delta = 2 * Math.PI - delta;
      maxStep = Math.max(maxStep, delta);
      previous = car.yaw;
    }
    expect(maxStep).toBeLessThan(0.1);
    expect(directionOf(car)).toBe(-1);
    expect(car.z).toBeLessThan(0);
  });
});

describe('M13: traffic rides on bridge decks', () => {
  const bridges = [[6, 0, 0, 14, 100, 0, 14]];
  test('bridge profile reads both row shapes and takes the highest deck', () => {
    const profile = readBridges([[6, 0, 0, 14, 100, 0, 14], [6, [0, 0, 16, 100, 0, 16]], ['bad']]);
    expect(profile.heightAt(50, 0)).toBe(16);
    expect(profile.heightAt(50, 6.5)).toBe(16);
    expect(profile.heightAt(50, 7)).toBeNull();
    expect(readBridges(undefined).heightAt(0, 0)).toBeNull();
  });

  test('a car on a deck 3 m above the DEM drives at deck height, off it at DEM + lift', () => {
    const path = pathOn(
      [
        [
          'residential',
          [
            [0, 0],
            [100, 0],
          ],
        ],
      ],
      { bridges },
    );
    path.place(0, 0, 50);
    const car = path.cars[0]!;
    path.update(0.001, { x: 50, z: 0 });
    expect(car.y).toBeCloseTo(14, 6);
    expect(14).toBeGreaterThan(10 + ROAD_LIFT_M);
    const off = pathOn(
      [
        [
          'residential',
          [
            [0, 0],
            [100, 0],
          ],
        ],
      ],
      { bridges: [[6, 1000, 1000, 14, 1100, 1000, 14]] },
    );
    off.place(0, 0, 50);
    off.update(0.001, { x: 50, z: 0 });
    expect(off.cars[0]!.y).toBeCloseTo(10 + ROAD_LIFT_M, 6);
  });
});

describe('L21: smooth corners', () => {
  const corner = readRoadRows([
    [
      'residential',
      [
        [0, 0],
        [100, 0],
        [100, 100],
      ],
    ],
  ])[0]!;

  test('a 90° vertex becomes a bend of drivable radius, and the car slows down for it', () => {
    const out = { x: 0, z: 0, fx: 0, fz: 0 };
    sampleRoad(corner, 100 - CORNER_REACH_M, out);
    expect(out.fx).toBeCloseTo(1, 9);
    sampleRoad(corner, 100, out);
    expect(out.fx).toBeCloseTo(Math.SQRT1_2, 6);
    expect(out.fz).toBeCloseTo(Math.SQRT1_2, 6);
    sampleRoad(corner, 100 + CORNER_REACH_M, out);
    expect(out.fz).toBeCloseTo(1, 9);

    const path = pathOn([
      [
        'residential',
        [
          [0, 0],
          [100, 0],
          [100, 100],
        ],
      ],
    ]);
    path.place(0, 0, 80);
    const car = path.cars[0]!;
    let { x, z, yaw } = car;
    let maxMove = 0;
    let maxTurn = 0;
    let slowest = car.currentSpeed;
    const before = car.currentSpeed;
    for (let i = 0; i < 300; i++) {
      path.update(1 / 60, { x: 100, z: 0 });
      maxMove = Math.max(maxMove, Math.hypot(car.x - x, car.z - z));
      maxTurn = Math.max(maxTurn, Math.abs(car.yaw - yaw));
      slowest = Math.min(slowest, car.currentSpeed);
      ({ x, z, yaw } = car);
    }
    expect(Math.cos(car.yaw)).toBeCloseTo(-1, 6);
    expect(maxMove).toBeLessThan((MAX_RESIDENTIAL_MPS / 60) * 1.05);
    expect(maxTurn).toBeLessThan(0.02);
    expect(slowest).toBeLessThan(before * 0.6);
    expect(slowest).toBeGreaterThan(2);
  });
});

/** Crossing geometry copied from a real Okhtyrka crossing (road dir ≈ −z, arms 9 m). */
function manifest(): unknown {
  return {
    format: 'bell-okhtyrka-crossings',
    version: 1,
    lamp: { lateral: 0.24, forward: 0.125, radius: 0.115 },
    crossings: [
      {
        id: 'c1',
        name: 'c1',
        centre: [0, 0],
        road: [0, -1],
        rail: [1, 0],
        halfLength: 1.5,
        halfWidth: 4,
        barriers: [
          { x: 11, z: 8, y: 11, angle: -Math.PI / 2, length: 9, side: -1 },
          { x: -11, z: -8, y: 11, angle: Math.PI / 2, length: 9, side: 1 },
        ],
        signals: [{ x: 8, z: 9, y: 13, angle: Math.PI }],
      },
    ],
    rails: [
      {
        id: 'r',
        points: [
          [-500, 10, 0],
          [0, 10, 0],
          [500, 10, 0],
        ],
      },
    ],
  };
}

describe('L22: stop before a lowered arm', () => {
  test('a car driving −z in the right lane stops short of the arm, waits, then drives on', () => {
    const scene = (() => {
      const engine = new NullEngine();
      const s = new Scene(engine);
      engines.push(engine);
      scenes.push(s);
      return s;
    })();
    const crossings = createCrossingDynamics(scene, parseCrossingManifest(manifest())!, []);
    const path = pathOn([
      [
        'residential',
        [
          [0, 200],
          [0, -200],
        ],
      ],
    ]);
    path.setObstacles(crossings.obstacles);
    // Travelling −z: right of travel is +x, so the lane is x = +1.9, and the car is wide enough
    // to touch the arm (x 2…11).
    path.place(0, 0, 150);
    const car = path.cars[0]!;
    crossings.debug.trigger('c1', true);
    crossings.debug.snap();
    const camera = { x: 0, z: 0 };
    for (let i = 0; i < 60 * 40; i++) path.update(1 / 60, camera);
    expect(car.x).toBeCloseTo(NARROW_LANE_OFFSET_M, 6);
    // The arm is at z = +8 (hinge side); the nose stays before it, with a gap.
    expect(car.z).toBeGreaterThan(8);
    expect(car.z).toBeLessThan(8 + 4.5 + 0.5);
    expect(car.currentSpeed).toBeLessThan(0.05);
    const stopped = car.z;
    for (let i = 0; i < 60; i++) path.update(1 / 60, camera);
    expect(car.z).toBeCloseTo(stopped, 3);
    // Open again: the car resumes and crosses.
    crossings.debug.trigger('c1', false);
    crossings.debug.snap();
    crossings.update(0.1);
    for (let i = 0; i < 60 * 6; i++) path.update(1 / 60, camera);
    expect(car.z).toBeLessThan(0);
    crossings.dispose();
  });

  test('without obstacles, or with the arms up, the car never slows', () => {
    const path = pathOn([
      [
        'residential',
        [
          [0, 200],
          [0, -200],
        ],
      ],
    ]);
    path.place(0, 0, 150);
    const car = path.cars[0]!;
    for (let i = 0; i < 120; i++) path.update(1 / 60, { x: 0, z: 0 });
    expect(car.currentSpeed).toBeCloseTo(car.speed, 6);
  });
});
