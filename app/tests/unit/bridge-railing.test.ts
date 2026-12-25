import { expect, test } from 'bun:test';
import { RAIL_HEIGHT_M, railingGeometry } from '../../src/render/bridge-railing-geometry';

test('a railing run stands on its line and is a metre high', () => {
  const { positions, indices } = railingGeometry([0, 10, 0, 5, 10, 0, 10, 11, 0]);
  const heights = positions.filter((_, i) => i % 3 === 1);
  const across = positions.filter((_, i) => i % 3 === 2);
  expect(Math.min(...heights)).toBeGreaterThan(9.9);
  expect(Math.max(...heights)).toBeGreaterThan(11 + RAIL_HEIGHT_M);
  expect(Math.max(...heights)).toBeLessThan(11 + RAIL_HEIGHT_M + 0.15);
  expect(Math.max(...across.map(Math.abs))).toBeLessThanOrEqual(0.05001);
  expect(Math.max(...indices)).toBeLessThan(positions.length / 3);
});

test('a run without a segment draws nothing', () => {
  expect(railingGeometry([1, 2, 3]).indices).toEqual([]);
});
