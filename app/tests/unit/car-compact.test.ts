import { expect, test } from 'bun:test';
import { compactCarLevel } from '../../src/render/cars/car-compact';
import type { CarGeometryData } from '../../src/traffic/car-wheels';

function level(indices: number[]): CarGeometryData {
  const values = (width: number, offset: number) =>
    Float32Array.from({ length: 8 * width }, (_, i) => offset + i);
  return {
    positions: values(3, 0),
    normals: values(3, -18),
    colours: Uint8Array.from(values(4, 192)),
    uvs: values(2, 24),
    wheels: values(4, 50),
    indices: Uint32Array.from(indices),
  };
}

test('a level keeps whole vertices in first-use order without changing shared source data', () => {
  const indices = [3, 0, 2, 2, 7, 3];
  const source = level(indices);
  const packed = compactCarLevel(source);
  expect(packed.indices).toEqual(Uint32Array.of(0, 1, 2, 2, 3, 0));
  const order = [3, 0, 2, 7];
  for (const [field, width] of [
    ['positions', 3],
    ['normals', 3],
    ['colours', 4],
    ['uvs', 2],
    ['wheels', 4],
  ] as const) {
    const data = source[field]!;
    expect(packed[field]!.constructor).toBe(data.constructor);
    expect([...packed[field]!]).toEqual(
      order.flatMap(id => [...data.subarray(id * width, (id + 1) * width)]),
    );
  }
  expect(source).toEqual(level(indices));
});

test('an empty level drops all vertices and leaves missing attributes absent', () => {
  const packed = compactCarLevel({ ...level([]), uvs: null, wheels: null });
  expect(packed).toEqual({
    positions: new Float32Array(),
    normals: new Float32Array(),
    colours: new Uint8Array(),
    uvs: null,
    wheels: null,
    indices: new Uint32Array(),
  });
});

test('a triangle with an index outside the source vertices is rejected', () => {
  expect(() => compactCarLevel(level([0, 8, 2]))).toThrow(RangeError);
});
