import { expect, test } from 'bun:test';
import { BUTTON } from '../../src/game/state';
import {
  isHelicopterLanded,
  stepHelicopterFlight,
  type HelicopterFlightState,
  type HelicopterHit,
} from '../../src/drive/helicopter-flight';
import { createHelicopterWorld, roofHeight } from '../../src/drive/helicopter-obstacles';
import type { TreesInBox } from '../../src/destruction/tree-trunks';

/** A 20 × 20 m house, 8 m high, north of the start: z from -40 to -20. */
const HOUSE = [-10, -40, 10, -40, 10, -20, -10, -20, 10, 18];
const world = (buildings: number[][] = [], treesInBox?: TreesInBox) =>
  createHelicopterWorld({ surface: { buildings }, groundAt: () => 10, treesInBox });

const fresh = (at: Partial<HelicopterFlightState> = {}): HelicopterFlightState => ({
  x: 0,
  y: 10,
  z: 0,
  yaw: 0,
  speed: 0,
  vy: 0,
  grounded: true,
  on: 'ground',
  ...at,
});

function fly(
  state: HelicopterFlightState,
  forward: number,
  buttons: number,
  seconds: number,
  scene = world(),
): HelicopterHit | null {
  for (let i = 0; i < seconds * 60; i++) {
    const hit = stepHelicopterFlight(state, { forward, strafe: 0, buttons }, 1 / 60, scene);
    if (hit) return hit;
  }
  return null;
}

test('it sits on its pad until the climb button lifts it, and lands softly again', () => {
  const state = fresh();
  fly(state, 0, 0, 0.5);
  expect(state.y).toBe(10);
  expect(isHelicopterLanded(state, 10)).toBe(true);
  fly(state, 0, BUTTON.HANDBRAKE, 3);
  expect(state.y).toBeGreaterThan(25);
  expect(fly(state, 0, BUTTON.SPRINT, 12)).toBeNull();
  expect(state.y).toBe(10);
  expect(isHelicopterLanded(state, 10)).toBe(true);
});

test('forward thrust moves along the nose', () => {
  const state = fresh({ y: 60, grounded: false });
  fly(state, 1, 0, 1);
  expect(state.z).toBeLessThan(-1);
  expect(Math.abs(state.x)).toBeLessThan(1e-6);
});

test('it lands on a flat roof and stays there instead of sinking', () => {
  const state = fresh({ y: 40, z: -30, grounded: false });
  expect(fly(state, 0, BUTTON.SPRINT, 12, world([HOUSE]))).toBeNull();
  expect(state.y).toBe(18);
  expect(state.on).toBe('roof');
  expect(state.grounded).toBe(true);
});

test('tall blocks have their deck under the parapet', () => {
  expect(roofHeight([0, 0, 1, 0, 1, 1, 0, 1, 100, 130])).toBeCloseTo(129.7);
  expect(roofHeight([0, 0, 1, 0, 1, 1, 0, 1, 100, 106])).toBe(106);
});

test('a slow touch of a wall stops it, a hard one is a crash', () => {
  const slow = fresh({ y: 13, z: -14, speed: 4, grounded: false });
  expect(fly(slow, 0, 0, 3, world([HOUSE]))).toBeNull();
  expect(slow.z).toBeGreaterThan(-20);
  const fast = fresh({ y: 13, speed: 30, grounded: false });
  expect(fly(fast, 1, 0, 2, world([HOUSE]))?.kind).toBe('wall');
});

test('above the roof it flies over the house', () => {
  const state = fresh({ y: 25, speed: 30, grounded: false });
  expect(fly(state, 1, 0, 2, world([HOUSE]))).toBeNull();
  expect(state.z).toBeLessThan(-40);
});

test('flying into a tree crown at speed breaks it', () => {
  const oak: TreesInBox = () => [[0, 10, -30, 1, 1, 0]];
  const state = fresh({ y: 14, speed: 25, grounded: false });
  expect(fly(state, 1, 0, 3, world([], oak))?.kind).toBe('tree');
});

test('diving fast into the ground is a hard landing', () => {
  const state = fresh({ y: 30, speed: 30, grounded: false });
  expect(fly(state, 1, BUTTON.SPRINT, 8)?.kind).toBe('hard');
});
