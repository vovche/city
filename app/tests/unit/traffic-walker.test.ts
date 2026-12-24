import { describe, expect, test } from 'bun:test';
import { LANE_OFFSET_M } from '../../src/traffic/traffic-graph';
import { ROAD_LIFT_M } from '../../src/traffic/traffic-height';
import {
  createTrafficPath,
  type TrafficCar,
  type TrafficSurface,
} from '../../src/traffic/traffic-path';

const FRAME_S = 1 / 60;
const terrain = {
  x0: -5000,
  z0: -5000,
  cell: 10000,
  n: 1,
  heights: [
    [0, 0],
    [0, 0],
  ],
};

function setup(
  points: [number, number][] = [
    [0, 0],
    [800, 0],
  ],
  distance = 100,
  speed = 12,
) {
  const surface: TrafficSurface = { terrain, roads: [['primary', points]] };
  const path = createTrafficPath(surface, 1);
  path.place(0, 0, distance);
  const car = path.cars[0]!;
  car.currentSpeed = speed;
  path.update(0, { x: 0, z: 0 });
  return { path, car };
}

const nose = (car: TrafficCar): number => car.x + car.length / 2;

function run(
  path: ReturnType<typeof createTrafficPath>,
  seconds: number,
  walker: { x: number; y: number; z: number } | null,
): void {
  for (let t = 0; t < seconds; t += FRAME_S) path.update(FRAME_S, { x: 0, z: 0 }, walker);
}

describe('traffic stops for a walker', () => {
  test('brakes early and smoothly, holds close in front, resumes when clear', () => {
    const { path, car } = setup();
    const walker = { x: 160, y: ROAD_LIFT_M, z: LANE_OFFSET_M };
    let previous = car.currentSpeed;
    let hardest = 0;
    for (let i = 0; i < 900; i++) {
      path.update(FRAME_S, { x: 0, z: 0 }, walker);
      // The last creep under 1 m/s may end in one hard frame.
      if (car.currentSpeed > 1)
        hardest = Math.max(hardest, (previous - car.currentSpeed) / FRAME_S);
      previous = car.currentSpeed;
    }
    expect(car.currentSpeed).toBe(0);
    expect(hardest).toBeLessThan(4);
    expect(walker.x - nose(car)).toBeGreaterThan(1);
    expect(walker.x - nose(car)).toBeLessThan(2);
    const held = car.x;
    run(path, 5, walker);
    expect(car.x).toBe(held);
    run(path, 2, null);
    expect(car.x).toBeGreaterThan(held + 3);
  });

  test('a walker on the centreline stops the car, one on the pavement does not', () => {
    for (const [z, stops] of [
      [0, true],
      [LANE_OFFSET_M + 1.8, false],
      [-LANE_OFFSET_M, false],
    ] as const) {
      const { path, car } = setup();
      run(path, 8, { x: 160, y: ROAD_LIFT_M, z });
      expect(car.currentSpeed === 0).toBe(stops);
    }
  });

  test('ignores a walker on another elevation or behind the body', () => {
    for (const walker of [
      { x: 160, y: ROAD_LIFT_M + 5, z: LANE_OFFSET_M },
      { x: 90, y: ROAD_LIFT_M, z: LANE_OFFSET_M },
    ]) {
      const { path, car } = setup();
      run(path, 1, walker);
      expect(car.currentSpeed).toBeGreaterThanOrEqual(12);
    }
  });

  test('a walker appearing right at the nose is hit, then the car rests at contact', () => {
    const { path, car } = setup();
    const walker = { x: nose(car) + 2, y: ROAD_LIFT_M, z: LANE_OFFSET_M };
    run(path, 2, walker);
    expect(car.currentSpeed).toBe(0);
    expect(walker.x - nose(car)).toBeGreaterThan(0.25);
    expect(walker.x - nose(car)).toBeLessThan(0.4);
  });

  test('sees round a bend', () => {
    const { path, car } = setup([
      [0, 0],
      [130, 0],
      [130, 300],
    ]);
    // Right-hand lane of the +z leg is at x = 130 - LANE_OFFSET_M.
    const walker = { x: 130 - LANE_OFFSET_M, y: ROAD_LIFT_M, z: 20 };
    run(path, 10, walker);
    expect(car.currentSpeed).toBe(0);
    const gap = walker.z - (car.z + car.length / 2);
    expect(gap).toBeGreaterThan(0.5);
    expect(gap).toBeLessThan(2.5);
  });

  test('sees through the U-turn into the returning lane', () => {
    const { path, car } = setup(
      [
        [0, 0],
        [120, 0],
      ],
      110,
      6,
    );
    const walker = { x: 100, y: ROAD_LIFT_M, z: -LANE_OFFSET_M };
    run(path, 15, walker);
    expect(car.currentSpeed).toBe(0);
    // Round the end and back in the other lane.
    expect(-Math.sin(car.yaw)).toBeLessThan(0);
    expect(Math.hypot(car.x - walker.x, car.z - walker.z)).toBeGreaterThan(car.length / 2 + 0.5);
  });
});
