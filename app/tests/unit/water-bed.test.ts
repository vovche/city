import { describe, expect, test } from 'bun:test';

import { createWaterField } from '../../src/drive/water-field';
import { parseWaterBed } from '../../src/drive/water-bed';

const SIDE = 4;

/** One tile at the origin, 3 m cells, every cell `depth` metres. */
function bed(depth: number) {
  const bytes = new ArrayBuffer(14 + 4 + SIDE * SIDE);
  const view = new DataView(bytes);
  view.setUint32(0, 0x31444542, true);
  view.setFloat32(4, 3, true);
  view.setUint16(8, SIDE, true);
  view.setUint32(10, 1, true);
  const cells = new Uint8Array(bytes, 18);
  // Rows hold steps from the cell before.
  for (let row = 0; row < SIDE; row++) cells[row * SIDE] = Math.round(depth / 0.05);
  return parseWaterBed(bytes);
}

describe('water bed', () => {
  test('reads depths and is silent outside its tiles', () => {
    expect(bed(2).depthAt(6, 6)).toBeCloseTo(2, 5);
    expect(bed(2).depthAt(-60, 6)).toBe(0);
  });

  test('lowers covered ground to the bed, not roads above the water', () => {
    const water = createWaterField();
    // A sheet of water at height 10 over the tile.
    water.addTile('a', Float32Array.of(0, 10, 0, 12, 10, 0, 0, 10, 12));
    water.setBed!(bed(2));
    expect(water.under!(3, 3, 9)).toBeCloseTo(8, 5);
    expect(water.under!(3, 3, 9.99)).toBeCloseTo(8, 5);
    expect(water.under!(3, 3, 10.1)).toBe(10.1);
    expect(water.under!(100, 100, 9)).toBe(9);
  });
});

test('depth differences wrap and the running depth resets on every row', () => {
  const side = 3;
  const bytes = new ArrayBuffer(14 + 4 + side * side);
  const view = new DataView(bytes);
  view.setUint32(0, 0x31444542, true);
  view.setFloat32(4, 1, true);
  view.setUint16(8, side, true);
  view.setUint32(10, 1, true);
  view.setInt16(14, -1, true);
  const cells = new Uint8Array(bytes, 18);
  cells.set([255, 2, 255, 1, 254, 2, 0, 255, 255]);
  const depths = parseWaterBed(bytes);
  expect([...cells]).toEqual([255, 1, 0, 1, 255, 1, 0, 255, 254]);
  expect(depths.depthAt(-1.5, 0.5)).toBeCloseTo(0.05);
  expect(depths.depthAt(-2.5, 1.5)).toBeCloseTo(0.05);
  expect(depths.depthAt(-0.5, 2.5)).toBeCloseTo(12.7);
});
