import { expect, test } from 'bun:test';
import { groundAt } from '../../src/poltava';

test('survey uses the clipped terrain for both height and access west of the origin', () => {
  const data = new Uint16Array([0, 10000, 0, 5000, 11000, 0, 0, 12000, 5000]);
  expect(groundAt(data, -1000, 79000)).toBe(100);
  expect(groundAt(data, -975, 79025)).toBe(107.5);
  expect(groundAt(data, -950, 79050)).toBe(115);
  expect(groundAt(data, -949, 79050)).toBeUndefined();
  expect(groundAt(new Uint16Array(9), 0, 0)).toBeUndefined();
});
