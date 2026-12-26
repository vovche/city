// A police car takes a sharp corner without a snap of its heading, and slows for it.
import { expect, test } from 'bun:test';
import { createTrail, driveWay, roadFrom, type Chaser } from '../../src/police/pursuit';
import { lanePose } from '../../src/police/route';
import { MAX_YAW_RATE, turnBy } from '../../src/police/smooth-way';

const DT = 1 / 60;
/** East for 60 m, then a right angle to the south for 60 m. */
const CORNER = [
  { x: 0, z: 0 },
  { x: 60, z: 0 },
  { x: 60, z: 60 },
];

function record(car: Chaser, step: () => void): { turn: number; slowest: number; off: number } {
  let turn = 0;
  let slowest = Infinity;
  let off = 0;
  for (let i = 0; i < 900; i++) {
    const before = car.yaw;
    step();
    turn = Math.max(turn, Math.abs(turnBy(before, car.yaw)));
    if (car.x > 52 && car.z < 8 && car.z > 0.1) slowest = Math.min(slowest, car.speed);
    off = Math.max(off, Math.min(Math.abs(car.z), Math.abs(car.x - 60)));
  }
  return { turn, slowest, off };
}

test('by road: the nose turns gradually, the car slows and stays near the road', () => {
  const car = { x: 0, z: 0, yaw: -Math.PI / 2, speed: 0, s: 0 };
  const road = roadFrom(car, CORNER);
  const seen = record(car, () => driveWay(car, road, 24, DT, () => false));
  expect(seen.turn).toBeLessThanOrEqual(MAX_YAW_RATE * DT + 1e-9);
  expect(seen.slowest).toBeLessThan(9);
  expect(seen.off).toBeLessThan(3);
  expect(car.z).toBeCloseTo(60, 1);
  expect(Math.abs(turnBy(car.yaw, Math.PI))).toBeLessThan(0.05);
});

test('on the trail of the player: the same', () => {
  const trail = createTrail();
  for (let x = 0; x <= 60; x += 3) trail.add(x, 0);
  for (let z = 3; z <= 60; z += 3) trail.add(60, z);
  const car = { ...trail.start(0)!, x: 0, z: 0, s: 0, yaw: -Math.PI / 2 };
  const seen = record(car, () => trail.drive(car, { x: 60, z: 60 }, 24, DT));
  expect(seen.turn).toBeLessThanOrEqual(MAX_YAW_RATE * DT + 1e-9);
  expect(seen.slowest).toBeLessThan(9);
  expect(car.z).toBeGreaterThan(50);
});

test('the ride to the station turns without steps', () => {
  let before = lanePose(CORNER, 0);
  let most = 0;
  let jump = 0;
  for (let m = 0.2; m <= 120; m += 0.2) {
    const pose = lanePose(CORNER, m);
    most = Math.max(most, Math.abs(turnBy(before.yaw, pose.yaw)));
    jump = Math.max(jump, Math.hypot(pose.x - before.x, pose.z - before.z));
    before = pose;
  }
  // A right angle spread over metres: a few degrees at every 20 cm.
  expect(most).toBeLessThan(0.08);
  expect(jump).toBeLessThan(0.4);
});
