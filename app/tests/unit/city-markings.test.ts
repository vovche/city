import { expect, test } from 'bun:test';
import { buildGroundTile, surfaceHeightAt } from '../../src/drive/surface-arrays';
import { drapeDashes } from '../../src/render/city/ground/markings';
import type { SourcePart } from '../../src/render/city/page-source';
import points from '../../src/traffic/road-rule-points.json';

const street = (x = 0, z = 0, material = 'road_major') =>
  buildGroundTile([
    {
      material,
      positions: [x - 8, 0, z - 2, x - 8, 0, z + 2, x + 8, 0.8, z + 2, x + 8, 0.8, z - 2],
      indices: [0, 1, 2, 2, 3, 0],
    },
  ])!;

function paint(...rows: number[][]): SourcePart {
  const pos: number[] = [],
    indices: number[] = [];
  for (const [x = 0, z = 0, width = 0.22, y = 0.48] of rows) {
    const v = pos.length / 3,
      h = width / 2;
    pos.push(x - 2, y, z - h, x - 2, y, z + h, x + 2, y, z + h, x + 2, y, z - h);
    indices.push(v, v + 1, v + 2, v, v + 2, v + 3);
  }
  return {
    node: '',
    material: 'road_marking',
    look: 0,
    positions: Float32Array.from(pos),
    indices: Uint16Array.from(indices),
    normals: new Float32Array(pos.length),
    uv: new Float32Array((pos.length / 3) * 2),
    ambient: null,
  };
}

test('lane paint follows a slope without putting a step under the wheels', () => {
  const ground = street(),
    part = paint([]);
  drapeDashes(part, ground);
  expect(part.indices.length).toBe(6);
  for (let i = 0; i < 4; i++) {
    const [x, y, z] = part.positions.subarray(i * 3, i * 3 + 3);
    const top = surfaceHeightAt(ground, x!, z!)!;
    expect(y! - top).toBeCloseTo(0.009, 5);
    expect(part.normals[3 * i]!).toBeCloseTo(-0.05, 4);
    expect(Math.abs(z!)).toBeCloseTo(0.073, 4);
    expect(part.ribbon![i]).toBe(1);
    expect(Math.abs(part.uv![2 * i]!)).toBe(1);
    expect(Math.abs(part.uv![2 * i + 1]!)).toBe(1);
  }
  expect(surfaceHeightAt(ground, 0, 0)).toBeCloseTo(0.4, 5);
});

test('both triangles of a dash clear an oblique crossing, even in a gap between stripes', () => {
  const [x = 0, z = 0] = points.zebras[2]!;
  const part = paint([x + 3.6, z], [x, z + 0.53, 0.52], [x, z - 0.53, 0.52], [x - 5.8, z]);
  const stripes = part.positions.slice(12, 36);
  // Copy one triangle as a face with its own vertices.
  part.positions = Float32Array.from([
    ...part.positions,
    ...[0, 2, 3].flatMap(i => Array.from(part.positions.subarray(3 * i, 3 * i + 3))),
  ]);
  part.indices.set([16, 17, 18], 3);
  part.indices.reverse();
  drapeDashes(part, street(x, z));
  expect(part.indices).toHaveLength(18);
  expect([...part.indices].every(v => v >= 4 && v < 16)).toBe(true);
  expect(part.positions.slice(12, 36)).toEqual(stripes);
  expect(part.ribbon!.slice(12, 16)).toEqual(Uint8Array.of(1, 1, 1, 1));
});

test('leave clipped fragments, sports ground paint and other decks alone', () => {
  const clipped = paint([]);
  clipped.indices = clipped.indices.subarray(0, 3);
  for (const [part, ground] of [
    [paint([0, 0, 0.24]), street(0, 0, 'ground_field_1')],
    [paint([0, 0, 0.22, 6]), street()],
    [paint([0, 0, 0.52]), street()],
    [paint([]), street(7, 0)],
    [clipped, street()],
  ] as const) {
    const positions = part.positions.slice();
    const indices = part.indices.slice();
    drapeDashes(part, ground);
    expect(part.positions).toEqual(positions);
    expect(part.indices).toEqual(indices);
  }
});
