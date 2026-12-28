import { expect, test } from 'bun:test';
import { median, starts } from '../../tools/bench-start';

test('a startup comparison alternates the order of the two builds', () => {
  expect(starts(3, false)).toEqual(['current', 'current', 'current']);
  expect(starts(2, true)).toEqual(['baseline', 'current', 'current', 'baseline']);
  for (const value of [0, -2, 1.5, Infinity, NaN, 51]) expect(() => starts(value, true)).toThrow();
});

test('summarise even and odd timings without reordering samples', () => {
  const times = [1000, 100, 8, 24];
  expect(median(times)).toBe(62);
  expect(times[0]).toBe(1000);
  expect(median([12, 8, 9])).toBe(9);
  for (const values of [[], [NaN], [Infinity], [-1, 21]]) expect(() => median(values)).toThrow();
});
