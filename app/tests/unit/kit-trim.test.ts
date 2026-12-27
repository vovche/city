import { expect, test } from 'bun:test';
import { kitFrames, FRAME_FLOATS } from '../../src/render/city/architecture/kit-faces';
import { casing, eaves, MODEL_FLOATS } from '../../src/render/city/architecture/trim-models';
import type { SourcePart } from '../../src/render/city/page-source';

const GROUND_M = 21;
const ground = () => GROUND_M;

function face(cell: number, width = 0.85, height = 1.2, y = GROUND_M + 1.4): SourcePart {
  // The two triangle indices are in reverse order here, with a different starting
  // corner. The edge runs diagonally so the normal can't be inferred from its box.
  const x = 904,
    z = -400,
    dx = 0.8 * width,
    dz = 0.6 * width;
  const u = Math.floor(cell % 8),
    v = Math.floor(cell / 8);
  const l = u + 0.0332,
    r = u + 0.9668,
    b = v + 0.9668,
    t = v + 0.0332;
  return {
    node: 'static/okhtyrka/kit_atlas',
    material: 'kit_atlas',
    look: 0,
    positions: Float32Array.from([
      x,
      y,
      z,
      x + dx,
      y,
      z + dz,
      x + dx,
      y + height,
      z + dz,
      x,
      y + height,
      z,
    ]),
    uv: Float32Array.from([l, b, r, b, r, t, l, t], n => n / 8),
    indices: Uint16Array.from([3, 0, 2, 1, 2, 0]),
    normals: new Float32Array(12),
    ambient: null,
  };
}

test('reordered kit triangles yield one measured opening with its outward orientation', () => {
  const part = face(19, 1.1, 1.6);
  const copy = structuredClone(part);
  const rows = kitFrames([part], ground)!;
  expect(rows.length).toBe(FRAME_FLOATS);
  [904.44, 22.4, -399.67, 19, -0.8, -0.6, 1.1, 1.6].forEach((value, i) =>
    expect(rows[i]).toBeCloseTo(value, 4),
  );
  expect(part).toEqual(copy);
  part.indices = Uint32Array.from([0, 2, 1, 0, 3, 2]);
  expect(kitFrames([part], ground)).toEqual(rows);
});

test('street trim respects floor height, authored glazing, image gutters and clipped walls', () => {
  const half = face(19);
  half.uv![2]! -= 0.04;
  const gable = face(56, 15, 4);
  gable.positions[6]! -= 3;
  const invalid = [
    face(19, 1, 1.2, GROUND_M + 4.4),
    face(23),
    face(24),
    half,
    gable,
    face(13, 10, 0.4),
    face(56, 2, 6),
    { ...face(19), material: 'shop_sign' },
    { ...face(19), uv: null },
  ];
  expect(kitFrames(invalid, ground)).toBeUndefined();
  expect(kitFrames([face(20)], () => NaN)).toBeUndefined();
});

test('apartment, house and entry frames share one placement format with the eaves', () => {
  const wall = face(56, 17, 5.9, GROUND_M);
  // The map crops a full cell to the size of the wall at eight texels per metre.
  wall.uv![2] = wall.uv![4] = wall.uv![0]! + 17 / 256;
  wall.uv![5] = wall.uv![7] = wall.uv![1]! - 5.9 / 256;
  const rows = kitFrames(
    [face(19), face(20), face(21), face(26, 1, 2.1, GROUND_M), face(60), wall],
    ground,
  )!;
  expect(rows.length).toBe(6 * FRAME_FLOATS);
  expect(Array.from(rows.filter((_, i) => i % FRAME_FLOATS === 3))).toEqual([
    56, 19, 20, 21, 26, 60,
  ]);
});

test('shared profiles are small finite triangle meshes with unit normals and real returns', () => {
  for (const create of [casing, eaves]) {
    const { vertices, indices } = create();
    expect(vertices.length % MODEL_FLOATS).toBe(0);
    expect(vertices.every(Number.isFinite)).toBe(true);
    expect(indices.length % 3).toBe(0);
    expect(Math.max(...indices)).toBeLessThan(vertices.length / MODEL_FLOATS);
    expect(indices.length / 3).toBeLessThan(450);
    const depths = vertices.filter((_, i) => i % MODEL_FLOATS === 4);
    expect(Math.min(...depths)).toBeLessThan(0);
    expect(Math.max(...depths)).toBeGreaterThan(0.1);
    for (let i = 0; i < vertices.length; i += MODEL_FLOATS) {
      expect(Math.hypot(vertices[i + 5]!, vertices[i + 6]!, vertices[i + 7]!)).toBeCloseTo(1, 5);
    }
  }
});

test('a recessed shell keeps its mouldings outside when its old windows face in', () => {
  const wall = face(56, 12, 5.9, GROUND_M);
  const sash = face(19);
  for (let i = 0; i < 4; i++) {
    wall.normals.set([-0.6, 0, 0.8], i * 3);
    sash.normals.set([0.6, 0, -0.8], i * 3);
    sash.positions[i * 3]! += 0.8 * 4 - 0.6 * 0.08;
    sash.positions[i * 3 + 2]! += 0.6 * 4 + 0.8 * 0.08;
  }
  const fitted = kitFrames([sash, wall], ground)!;
  for (const i of [0, FRAME_FLOATS]) {
    expect(fitted[i + 4]).toBeCloseTo(0.8, 4);
    expect(fitted[i + 5]).toBeCloseTo(0.6, 4);
  }
});
