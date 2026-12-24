import { expect, test } from 'bun:test';
import { airAt, hazeLoss } from '../../src/render/light/air';
import { SKY_DAY } from '../../src/render/light/sky-model';

/** Share of green light that is left after `distance` seen from `height`, m. */
const left = (height: number, distance: number): number => {
  const { clear, haze } = airAt(SKY_DAY, height);
  return Math.exp(-(clear * distance + hazeLoss(haze * distance)));
};

test('a street keeps its contrast, the end of the loaded town is lost in haze', () => {
  expect(left(2, 300)).toBeGreaterThan(0.9);
  expect(left(2, 2400)).toBeCloseTo(SKY_DAY.haze, 2);
});

test('a plane sees 8 km far', () => {
  expect(left(500, 8000)).toBeWithin(0.06, 0.3);
  expect(left(500, 2400)).toBeGreaterThan(0.45);
});

test('haze only thins out upwards', () => {
  let last = Infinity;
  for (const height of [-5, 0, 0.01, 1, 50, 200, 1000, 5000]) {
    const { haze } = airAt(SKY_DAY, height);
    expect(haze).toBeLessThanOrEqual(last);
    last = haze;
  }
});
