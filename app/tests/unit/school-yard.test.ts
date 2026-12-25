import { describe, expect, test } from 'bun:test';
import { SKIRT_M, YARD, yardHeight } from '../../src/site/school-yard';

describe('school yard ground', () => {
  test('slopes from the raised back yard to the front', () => {
    expect(yardHeight(-30, -60)).toBe(0);
    expect(yardHeight(0, 30)).toBe(-1.5);
    expect(yardHeight(45, 0)!).toBeCloseTo(-0.83, 2);
  });

  test('comes down to the land at the end of the skirt', () => {
    expect(yardHeight(0, YARD.z0 - SKIRT_M)).toBe(-1.5);
    expect(yardHeight(0, YARD.z0 - SKIRT_M / 2)).toBe(-0.75);
    expect(yardHeight(0, YARD.z0 - SKIRT_M - 1)).toBeNull();
  });
});
