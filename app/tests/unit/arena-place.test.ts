import { expect, test } from 'bun:test';
import {
  ARENA_AT,
  ARENA_SOLIDS,
  arenaSolids,
  CANVAS_HALF_M,
  fromRing,
  INVITE_M,
  LEG_M,
  ROPES_HALF_M,
  sideAt,
  STANDS,
} from '../../src/fight/place';
import { RING_HALF_M } from '../../src/fight/space';

test('the ring holds the fighters, and the stands leave a way round it', () => {
  expect(RING_HALF_M).toBeLessThan(ROPES_HALF_M);
  expect(ROPES_HALF_M).toBeLessThan(CANVAS_HALF_M);
  expect(STANDS.fromM - STANDS.rowM / 2 - CANVAS_HALF_M).toBeGreaterThan(0.8);
  expect(LEG_M).toBeGreaterThan(CANVAS_HALF_M);
  // Whoever stands behind the crowd is still invited.
  expect(INVITE_M).toBeGreaterThan(STANDS.fromM + STANDS.rows * STANDS.rowM + 1);
});

test('the solids have numbers of their own and stay on the island', () => {
  const boxes = arenaSolids();
  expect(boxes).toHaveLength(ARENA_SOLIDS.count);
  for (let side = 0; side < 4; side++) {
    const { x, z } = sideAt(side, 1);
    expect(Math.hypot(x, z)).toBeCloseTo(1, 6);
    const at = fromRing(x * STANDS.fromM, z * STANDS.fromM);
    expect(Math.hypot(at.x - ARENA_AT.x, at.z - ARENA_AT.z)).toBeCloseTo(STANDS.fromM, 6);
  }
});
