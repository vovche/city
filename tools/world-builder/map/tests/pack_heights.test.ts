import { expect, test } from 'bun:test';
import { readHeights } from '../../../../app/src/drive/terrain-file';
import { packHeights } from '../kamianets/pack_heights.mjs';

test('the heights of a canyon come back to the centimetre', () => {
  const rows = Array.from({ length: 41 }, (_, j) =>
    Array.from({ length: 41 }, (_, i) => Math.round((i > 20 ? 141.06 : -4.09) * 100 + Math.sin(i * j) * 900) / 100),
  );
  expect(readHeights(packHeights(rows).buffer, 40)).toEqual(rows);
});

test('heights the file cannot hold are refused', () => {
  expect(() => packHeights([[1.234, 0], [0, 0]])).toThrow('cannot hold');
  expect(() => packHeights([[400, 0], [0, 0]])).toThrow('cannot hold');
});
