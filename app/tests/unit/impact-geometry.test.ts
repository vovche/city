import { describe, expect, test } from 'bun:test';
import {
  bodiesHit,
  hitsPerson,
  type ImpactPose,
  type MovingBody,
} from '../../src/drive/impact-geometry';

const pose = (x: number, z: number, yaw = 0, y = 0): ImpactPose => ({ x, y, z, yaw });

/** A 4 × 2 × 1.5 m car. */
const car = (from: ImpactPose, to: ImpactPose = from): MovingBody => ({
  from,
  to,
  length: 4,
  width: 2,
  height: 1.5,
});

describe('hitsPerson', () => {
  test('uses the whole oriented footprint', () => {
    const body = car(pose(0, 0));
    expect(hitsPerson(body, { x: 0, y: 0, z: 2.37 })).toBe(true);
    expect(hitsPerson(body, { x: 0, y: 0, z: 2.4 })).toBe(false);
    expect(hitsPerson(body, { x: 1.37, y: 0, z: 0 })).toBe(true);
    expect(hitsPerson(body, { x: 2, y: 0, z: 0 })).toBe(false);
    const turned = car(pose(0, 0, Math.PI / 2));
    expect(hitsPerson(turned, { x: 2, y: 0, z: 0 })).toBe(true);
    expect(hitsPerson(turned, { x: 0, y: 0, z: 2 })).toBe(false);
  });

  test('rounds the corners: a diagonal near-miss is a miss', () => {
    const body = car(pose(0, 0));
    // 0.3 m beyond both edges is 0.42 m from the corner.
    expect(hitsPerson(body, { x: 1.3, y: 0, z: 2.3 })).toBe(false);
    expect(hitsPerson(body, { x: 1.25, y: 0, z: 2.25 })).toBe(true);
  });

  test('does not tunnel, forwards or in reverse', () => {
    const person = { x: 0, y: 0, z: 10 };
    expect(hitsPerson(car(pose(0, 0), pose(0, 30)), person)).toBe(true);
    expect(hitsPerson(car(pose(0, 30), pose(0, 0)), person)).toBe(true);
    expect(hitsPerson(car(pose(0, 0), pose(0, 7)), person)).toBe(false);
    expect(hitsPerson(car(pose(1.5, 0), pose(1.5, 30)), person)).toBe(false);
  });

  test('judges relative motion, not the two paths separately', () => {
    const body = car(pose(0, 0), pose(0, 20));
    // Crosses the car's lane in step with it.
    expect(hitsPerson(body, { x: -10, y: 0, z: 10 }, { x: 10, y: 0, z: 10 })).toBe(true);
    // Crosses where the car has already been, later than it left.
    expect(hitsPerson(body, { x: -30, y: 0, z: 3 }, { x: 3, y: 0, z: 3 })).toBe(false);
    // Running ahead at the same speed.
    expect(hitsPerson(body, { x: 0, y: 0, z: 3 }, { x: 0, y: 0, z: 23 })).toBe(false);
  });

  test('follows a turning body', () => {
    const body = car(pose(0, 0, 0), pose(0, 0, Math.PI / 2));
    const diagonal = { x: 1.4, y: 0, z: 1.4 };
    expect(hitsPerson(car(body.from), diagonal)).toBe(false);
    expect(hitsPerson(car(body.to), diagonal)).toBe(false);
    expect(hitsPerson(body, diagonal)).toBe(true);
  });

  test('takes the short way round the yaw seam', () => {
    const body = car(pose(0, 0, Math.PI - 0.05), pose(0, 0, -Math.PI + 0.05));
    expect(hitsPerson(body, { x: 2, y: 0, z: 0 })).toBe(false);
  });

  test('filters by height over the step', () => {
    const person = { x: 0, y: 0, z: 0 };
    expect(hitsPerson(car(pose(0, 0, 0, 1.7)), person)).toBe(true);
    expect(hitsPerson(car(pose(0, 0, 0, 1.8)), person)).toBe(false);
    expect(hitsPerson(car(pose(0, 0, 0, -1.6)), person)).toBe(false);
    // Passes over at a height, comes down only afterwards.
    expect(hitsPerson(car(pose(0, -10, 0, 8), pose(0, 30, 0, 0)), person)).toBe(false);
  });
});

describe('bodiesHit', () => {
  const train = (from: ImpactPose, to: ImpactPose = from): MovingBody => ({
    from,
    to,
    length: 16.6,
    width: 3.16,
    height: 3.6,
  });

  test('a train sweeping through a standing car', () => {
    const standing = car(pose(0, 0, Math.PI / 2));
    expect(bodiesHit(train(pose(0, -30), pose(0, 30)), standing)).toBe(true);
    expect(bodiesHit(standing, train(pose(0, 30), pose(0, -30)))).toBe(true);
    expect(bodiesHit(train(pose(3.7, -30), pose(3.7, 30)), standing)).toBe(false);
  });

  test('corner near-miss between crossed footprints', () => {
    const diagonal = car(pose(3.8, 0, Math.PI / 4));
    expect(bodiesHit(train(pose(0, 0)), diagonal)).toBe(false);
    expect(bodiesHit(train(pose(0, 0)), car(pose(3.6, 0, Math.PI / 4)))).toBe(true);
  });

  test('relative motion and height', () => {
    const chased = car(pose(0, 11), pose(0, 31));
    expect(bodiesHit(train(pose(0, 0), pose(0, 20)), chased)).toBe(false);
    expect(bodiesHit(train(pose(0, 0), pose(0, 23)), chased)).toBe(true);
    expect(bodiesHit(train(pose(0, 0, 0, 2)), car(pose(0, 0)))).toBe(false);
  });
});
