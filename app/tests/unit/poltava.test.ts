import { expect, test } from 'bun:test';
import { groundAt, POLTAVA_SURVEY, SUMY_SURVEY } from '../../src/poltava';

test('survey uses the clipped terrain for both height and access west of the origin', () => {
  const data = new Uint16Array([0, 10000, 0, 5000, 11000, 0, 0, 12000, 5000]);
  expect(groundAt(data, -1000, 79000)).toBe(100);
  expect(groundAt(data, -975, 79025)).toBe(107.5);
  expect(groundAt(data, -950, 79050)).toBe(115);
  expect(groundAt(data, -949, 79050)).toBeUndefined();
  expect(groundAt(new Uint16Array(9), 0, 0)).toBeUndefined();
});

test('groundAt resolves height and bed depth on negative z tiles (Sumy range)', () => {
  // Tile -3_-66 covers x in [-3000, -2000), z in [-66000, -65000).
  const ground = new Uint16Array([0, 13500, 0, 10000, 14500, 0, 0, 15500, 10000]);
  const bed = new Uint16Array([0, 13200, 0, 10000, 14200, 0, 0, 15200, 10000]);
  expect(groundAt(ground, -2920, -65920)).toBe(147);
  expect(groundAt(bed, -2920, -65920)).toBe(144);
  // Tile 0_-66 at x = 0, z = -65920.
  expect(groundAt(ground, 0, -65920)).toBe(143);
  expect(groundAt(ground, -2899, -65900)).toBeUndefined();
  expect(POLTAVA_SURVEY).toMatchObject({ base: '/poltava', param: 'poltava', endLabel: 'Полтава' });
  expect(SUMY_SURVEY).toMatchObject({ base: '/sumy', param: 'sumy', endLabel: 'Суми' });
});
