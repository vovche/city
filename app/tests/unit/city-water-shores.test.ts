import { expect, test } from 'bun:test';
import { buildWaterTile } from '../../src/drive/surface-arrays';
import { createGroundHeights } from '../../src/render/city/water/drawn-ground';
import {
  createShoreField,
  SHORE_REACH_M,
  shoreByte,
  shoreMetres,
} from '../../src/render/city/water/shore-field';
import { outlineOf } from '../../src/render/city/water/shore-outline';

const GRID = { x0: -64, z0: -64, size: 128, texelM: 1 };

/** Two triangles over a rectangle; the level falls by `drop` along x. */
const plate = (x0: number, z0: number, x1: number, z1: number, y = 5, drop = 0): Float32Array => {
  const [w, e] = [y, y - drop];
  return Float32Array.from([
    ...[x0, w, z0, x0, w, z1, x1, e, z1],
    ...[x0, w, z0, x1, e, z1, x1, e, z0],
  ]);
};
const nowhere = (): number => NaN;

test('a byte keeps a distance to a tenth of a metre', () => {
  for (const metres of [-9.3, -0.4, 0, 1.7, 12])
    expect(Math.abs(shoreMetres(shoreByte(metres)) - metres)).toBeLessThan(0.06);
});

test('the outline of a plate has its four sides and no diagonal, normals to the land', () => {
  const outline = outlineOf(plate(0, 0, 10, 4));
  expect(outline.length).toBe(4 * 6);
  for (let e = 0; e < outline.length; e += 6) {
    const middleX = (outline[e]! + outline[e + 2]!) / 2;
    const middleZ = (outline[e + 1]! + outline[e + 3]!) / 2;
    expect((middleX - 5) * outline[e + 4]! + (middleZ - 2) * outline[e + 5]!).toBeGreaterThan(0);
  }
});

test('distances grow from the edge, positive in the water', () => {
  const field = createShoreField(GRID, nowhere);
  expect(field.addTile('a', buildWaterTile(plate(-20, -10, 20, 10, 5, 1)))).not.toBeNull();
  expect(field.insideAt(0.5, 0.5)).toBeCloseTo(9.5, 0);
  expect(field.insideAt(0.5, 12.5)).toBeCloseTo(-2.5, 0);
  expect(field.insideAt(0.5, 60)).toBeLessThan(-SHORE_REACH_M + 0.3);
  expect(field.waterNear(0, 10.5, -0.5)).toMatchObject({ still: false });
});

test('the seam between two tiles is no shore', () => {
  const field = createShoreField(GRID, nowhere);
  field.addTile('a', buildWaterTile(plate(-30, -8, 0, 8, 5, 1)));
  expect(field.insideAt(-1, 0.5)).toBeLessThan(2);
  field.addTile('b', buildWaterTile(plate(0, -8, 30, 8, 4, 1)));
  expect(field.insideAt(-1, 0.5)).toBeGreaterThan(6);
  expect(field.insideAt(1, 0.5)).toBeGreaterThan(6);
});

test('the same water twice changes nothing', () => {
  const field = createShoreField(GRID, nowhere);
  const water = buildWaterTile(plate(-20, -10, 20, 10));
  field.addTile('a', water);
  expect(field.addTile('a', water)).toBeNull();
});

test('a lake ends where the ground comes out of it', () => {
  // Ground rises by 0.2 m per metre along x and passes the level of the lake at x = 4.
  const ground = (x: number): number => 5 + (x - 4) * 0.2;
  const field = createShoreField(GRID, ground);
  field.addTile('lake', buildWaterTile(plate(-20, -20, 20, 20)));
  expect(field.insideAt(4, 0.5)).toBeCloseTo(0, 0);
  expect(field.insideAt(10.5, 0.5)).toBeLessThan(-5);
  expect(field.insideAt(-5.5, 0.5)).toBeGreaterThan(8);
  expect(field.waterNear(0, 0, 4)).toEqual({ level: 5, still: true });
});

test('distances that come with the map stay as they are', () => {
  const given = new Uint8Array(GRID.size * GRID.size).fill(200);
  const field = createShoreField(GRID, nowhere, given);
  field.addTile('a', buildWaterTile(plate(-20, -10, 20, 10)));
  expect(field.insideAt(0, 50)).toBeCloseTo(shoreMetres(200), 5);
});

test('detailed ground wins over the far version of a tile and is not replaced by it', () => {
  const heights = createGroundHeights();
  const tile = (value: number) => ({
    x0: 0,
    z0: 0,
    stepM: 10,
    side: 2,
    data: new Float32Array(4).fill(value),
  });
  expect(heights.at(5, 5)).toBeNaN();
  expect(heights.set('a', tile(1), false)).toBe(true);
  expect(heights.set('a', tile(2), true)).toBe(true);
  expect(heights.set('a', tile(1), false)).toBe(false);
  expect(heights.at(5, 5)).toBe(2);
});
