import { expect, test } from 'bun:test';
import { buildWaterTile, surfaceHeightAt, WATER_CELL_M } from '../../src/drive/surface-arrays';
import { createWaterField } from '../../src/drive/water-field';
import { createShoreField } from '../../src/render/city/water/shore-field';

function sheet(x: number, y: number, z: number, size = 8) {
  return Float32Array.of(x, y, z, x + size, y, z, x, y, z + size);
}

test('cached wet and dry cells follow publication, replacement, rollback and clear', () => {
  const field = createWaterField();
  const publish = field.stagePreparedTile!('lake', buildWaterTile(sheet(-9, 2, -9)));
  expect(field.surfaceAt(-8, -8)).toBeNull();
  publish();
  expect(field.surfaceAt(-8, -8)).toBe(2);
  const old = field.captureTile!('lake');
  const replace = field.stagePreparedTile!('lake', buildWaterTile(sheet(1, 4, 1)));
  expect(field.surfaceAt(-8, -8)).toBe(2);
  expect(field.surfaceAt(2, 2)).toBeNull();
  replace();
  expect(field.surfaceAt(-8, -8)).toBeNull();
  expect(field.surfaceAt(2, 2)).toBe(4);
  field.installPreparedTile!('lake', old);
  expect(field.surfaceAt(-8, -8)).toBe(2);
  expect(field.surfaceAt(2, 2)).toBeNull();
  field.addTile('river', sheet(-9, 7, -9));
  expect(field.surfaceAt(-8, -8)).toBe(7);
  field.removeTile('river');
  expect(field.surfaceAt(-8, -8)).toBe(2);
  field.clear();
  expect(field.surfaceAt(-8, -8)).toBeNull();
});

test('sharing a cell or cache slot never shares a height or drops an edge hit', () => {
  const field = createWaterField();
  const offset = WATER_CELL_M * 256;
  const lake = buildWaterTile(sheet(5, 3, 5))!;
  field.installPreparedTile!('lake', lake);
  field.addTile('far', sheet(5 - offset, 9, 5));
  for (let i = 0; i < 3; i++) {
    expect(field.surfaceAt(6 - offset, 6)).toBe(9);
    expect(field.surfaceAt(6, 6)).toBe(3);
    expect(field.surfaceAt(15, 15)).toBeNull();
    // The existing barycentric tolerance extends just past the tile's exact bounds.
    expect(field.surfaceAt(5 - 1e-6, 6)).toBeCloseTo(3);
    expect(field.surfaceAt(5 - 1e-4, 6)).toBeNull();
  }
});

test('mixed and overflow-only water keep their unindexed faces, even outside the key range', () => {
  const field = createWaterField();
  const mixed = buildWaterTile(Float32Array.of(...sheet(0, 4, 0), ...sheet(0, 2, 0, 1e12)))!;
  const giant = buildWaterTile(sheet(-1, 1, -1, 1e13))!;
  field.installPreparedTile!('mixed', mixed);
  field.installPreparedTile!('giant', giant);
  for (const x of [1, -0.5, 64, 1e10, 2e12, 1e14, Infinity, NaN]) {
    const levels = [mixed, giant].map(t => surfaceHeightAt(t, x, 1)).filter(y => y !== null);
    expect(field.surfaceAt(x, 1)).toBe(levels.length ? Math.max(...levels) : null);
  }
});

test('shore probes recheck the highest level and still water when a tile arrives or moves', () => {
  const field = createShoreField({ x0: 0, z0: 0, size: 32, texelM: 1 }, () => NaN);
  const probe = () => field.waterNear(2, 2, 2);
  expect(probe()).toBeNull();
  const river = sheet(1, 3, 1);
  river[4] = 11;
  field.addTile('river', buildWaterTile(river));
  expect(probe()).toEqual({ level: 4, still: false });
  field.addTile('lake', buildWaterTile(sheet(1, 4, 1)));
  expect(probe()).toEqual({ level: 4, still: true });
  field.addTile('lake', buildWaterTile(sheet(12, 5, 12)));
  expect(probe()).toEqual({ level: 4, still: false });
  expect(field.waterNear(13, 13, 2)).toEqual({ level: 5, still: true });
});
