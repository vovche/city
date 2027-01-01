import { expect, test } from 'bun:test';
import { wayToNearest } from '../../src/ui/way-arrow';

const EYE = { x: 0, z: 0 };
const LOOK = { x: 0, z: 1 };

test('the way leads to the closest place', () => {
  const places = [
    { x: 0, z: 400 },
    { x: 0, z: 120 },
  ];
  expect(wayToNearest(places, EYE, LOOK)).toBe('↑ 120 м');
});

test('a town without such places gives no way and does not fail', () => {
  expect(wayToNearest([], EYE, LOOK)).toBe('');
});
