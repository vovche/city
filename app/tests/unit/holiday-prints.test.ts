import { expect, test } from 'bun:test';
import { PATCH, printDistance, printRelief } from '../../src/render/holiday-prints';

const SHAPES = ['trackHare', 'trackFox', 'trackDeer'] as const;

test('each animal presses its own prints into a patch that stays above the ground', () => {
  const marks = SHAPES.map(shape => {
    const { positions, indices, colors } = printRelief(shape);
    expect(colors.length / 4).toBe(positions.length / 3);
    expect(Math.max(...indices)).toBeLessThan(positions.length / 3);
    expect(Math.min(...positions.filter((_, i) => i % 3 === 1))).toBeGreaterThanOrEqual(0);
    let inside = '';
    for (let z = -PATCH.long / 2; z < PATCH.long / 2; z += 0.05)
      for (let x = -PATCH.wide / 2; x < PATCH.wide / 2; x += 0.05)
        inside += printDistance(shape, x, z) < 0 ? '1' : '0';
    return inside;
  });
  expect(new Set(marks).size).toBe(SHAPES.length);
});
