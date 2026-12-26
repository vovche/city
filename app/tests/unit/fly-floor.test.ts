import { expect, test } from 'bun:test';
import { FLY_CLEARANCE_M, flyFloor } from '../../src/camera/fly-floor';

const flat = { ground: 10, surface: null, deck: null };

test('the terrain is the floor, under water its bed', () => {
  expect(flyFloor(flat, 50)).toBe(10 + FLY_CLEARANCE_M);
  expect(flyFloor(flat, -20)).toBe(10 + FLY_CLEARANCE_M);
});

test('a street above the terrain holds the camera', () => {
  expect(flyFloor({ ...flat, surface: 10.2 }, 12)).toBeCloseTo(10.2 + FLY_CLEARANCE_M);
});

test('a bridge holds from above and lets through from below', () => {
  const bridge = { ground: 0, surface: 8, deck: 8 };
  expect(flyFloor(bridge, 9)).toBe(8 + FLY_CLEARANCE_M);
  expect(flyFloor(bridge, 3)).toBe(FLY_CLEARANCE_M);
});
