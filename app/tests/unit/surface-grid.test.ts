import { expect, test } from 'bun:test';
import {
  buildGroundTile,
  isPreparedSurface,
  surfaceHeightAt,
  surfaceTopAt,
  type SurfaceGeometry,
} from '../../src/drive/surface-arrays';

function face(
  x: number,
  z: number,
  size: number,
  y: number,
  material = 'road_major',
): SurfaceGeometry {
  return { positions: [x, y, z, x + size, y, z, x, y, z + size], indices: [0, 1, 2], material };
}

test('ground rows skip holes and keep source order where faces share negative cells', () => {
  const tile = buildGroundTile([
    face(-8, -8, 8, 3, 'road_gravel'),
    face(16, 8, 2, 1),
    face(-4, -4, 2, 3),
  ])!;
  const stride = 2 ** 26;
  expect(tile.keys).toEqual(Float64Array.of(-stride - 1, -stride, -1, 0, stride * 2 + 1));
  expect(tile.offsets).toEqual(Uint32Array.of(0, 2, 3, 4, 5, 6));
  expect(tile.refs).toEqual(Uint32Array.of(0, 2, 0, 0, 0, 1));
  expect(surfaceTopAt(tile, -4, -4)).toEqual({ y: 3, kind: 'gravel' });
  expect(surfaceHeightAt(tile, 10, 4)).toBeNull();
  expect(isPreparedSurface(tile, 'ground')).toBe(true);
});

test('the last float rounds up to the next grid cell while the world bounds stay precise', () => {
  const edge = 8 - 1e-8;
  const tile = buildGroundTile([face(-0, -0, edge, 2)])!;
  expect(tile.bounds.maxX).toBe(edge);
  expect(tile.triangles[3]).toBe(8);
  expect(tile.keys.length).toBe(4);
  expect(tile.keys[0]).toBe(0);
  expect(tile.refs).toEqual(Uint32Array.of(0, 0, 0, 0));
  expect(surfaceHeightAt(tile, edge, 0)).toBe(2);
  expect(surfaceHeightAt(tile, 8, 0)).toBeNull();
});

test('an oversized face inside a compact tile stays in overflow without renumbering neighbours', () => {
  const tile = buildGroundTile([face(0, 0, 2, 1), face(0, 0, 1024, 7), face(16, 16, 2, 4)])!;
  expect(tile.keys.length).toBe(2);
  expect(tile.refs).toEqual(Uint32Array.of(0, 2));
  expect(tile.overflow).toEqual(Uint32Array.of(1));
  expect(surfaceHeightAt(tile, 16, 16)).toBe(7);
  expect(isPreparedSurface(tile, 'ground')).toBe(true);
});

test('small faces far apart use only their own rows', () => {
  const far = 1_000_000;
  const tile = buildGroundTile([face(far, far, 2, 1), face(-far, -far, 2, 3)])!;
  expect(tile.keys.length).toBe(2);
  expect(tile.refs).toEqual(Uint32Array.of(1, 0));
  expect(surfaceHeightAt(tile, far, far)).toBe(1);
  expect(surfaceHeightAt(tile, -far, -far)).toBe(3);
  expect(isPreparedSurface(tile, 'ground')).toBe(true);
});

test('only newly occupied cells consume the tile budget and the next face remains queryable', () => {
  // Eight 128 × 128 cell squares fill the grid. The first face repeats, and the final one
  // hits the safety limit even though its cell is occupied already.
  const squares = Array.from({ length: 8 }, (_, i) => face(i * 1024, 0, 1016, i));
  const tile = buildGroundTile([squares[0]!, ...squares, face(0, 0, 2, 20)])!;
  expect(tile.keys.length).toBe(131072);
  expect(tile.overflow).toEqual(Uint32Array.of(9));
  expect(surfaceHeightAt(tile, 1, 1)).toBe(20);
  expect(isPreparedSurface(tile, 'ground')).toBe(true);
});
