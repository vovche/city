import { expect, test } from 'bun:test';
import { smoothDomes, turnInvertedWalls, type RepairPart } from '../../src/render/tile-repair';
import { glbRepairParts, repairTileBuffer } from '../../src/render/tile-repair-buffer';
import { glbOf, triangle } from './tile-binary-fixture';

const SIDE_M = 10;
const RECESS_M = 0.14;

type Corner = readonly [x: number, z: number];
const SQUARE: readonly Corner[] = [
  [0, 0],
  [0, SIDE_M],
  [SIDE_M, SIDE_M],
  [SIDE_M, 0],
];

/** Walls of a block, each a quad with its own vertices; `inward` winds them inside out. */
function block(inward: boolean, ring = SQUARE, walls = ring.length): RepairPart {
  const positions: number[] = [],
    normals: number[] = [],
    indices: number[] = [];
  for (let i = 0; i < walls; i++) {
    const [ax, az] = ring[i]!,
      [bx, bz] = ring[(i + 1) % ring.length]!;
    const first = positions.length / 3;
    positions.push(ax, 0, az, bx, 0, bz, bx, SIDE_M, bz, ax, SIDE_M, az);
    const sign = inward ? -1 : 1;
    const length = Math.hypot(bx - ax, bz - az);
    const nx = (-(bz - az) / length) * sign,
      nz = ((bx - ax) / length) * sign;
    for (let k = 0; k < 4; k++) normals.push(nx, 0, nz);
    for (const [a, b, c] of [
      [0, 1, 2],
      [0, 2, 3],
    ] as const)
      indices.push(first + a, first + (inward ? c : b), first + (inward ? b : c));
  }
  return {
    material: 'panel_gray_tex_b',
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    indices: new Uint16Array(indices),
    values: [0, 0, 0, 1, 1, 1],
  };
}

test('a block that is inside out is turned and steps back behind its windows', () => {
  const [right, wrong] = [block(false), block(true)];
  const untouched = right.positions.slice();
  expect(turnInvertedWalls(right)).toBe(0);
  expect(right.positions).toEqual(untouched);

  expect(turnInvertedWalls(wrong)).toBe(1);
  expect([...wrong.normals].map(v => v + 0)).toEqual([...right.normals].map(v => v + 0));
  const xz = [...wrong.positions].filter((_, i) => i % 3 !== 1);
  expect(Math.min(...xz)).toBeCloseTo(RECESS_M, 5);
  expect(Math.max(...xz)).toBeCloseTo(SIDE_M - RECESS_M, 5);
  // Every wall kept its corners: only the two recessed coordinates are left.
  expect(new Set(xz.map(v => v.toFixed(3))).size).toBe(2);
  expect(turnInvertedWalls(wrong)).toBe(0);
});

test('a house cut by the rim of its tile stays there and does not wrap round to the other rim', () => {
  // Two slanted walls that run out of the tile: stepping back moves their ends over its rim.
  const cut = block(
    true,
    [
      [SIDE_M, 0],
      [0, SIDE_M / 2],
      [SIDE_M, SIDE_M],
    ],
    2,
  );
  // The way of a packed tile: whole numbers of its box, four per corner, the rim at the last one.
  const rim = 32767;
  const half = SIDE_M / 2;
  const packed = new Int16Array((cut.positions.length / 3) * 4);
  for (let v = 0; v < packed.length / 4; v++)
    for (let axis = 0; axis < 3; axis++)
      packed[v * 4 + axis] = Math.round((cut.positions[v * 3 + axis]! / half - 1) * rim);
  const before = packed.slice();
  const part = { ...cut, positions: packed, values: [half, half, half, half, half, half] };
  expect(turnInvertedWalls(part)).toBe(1);
  const moved = [...packed].map((value, i) => (Math.abs(value - before[i]!) / rim) * half);
  expect(Math.max(...moved)).toBeGreaterThan(RECESS_M / 2);
  expect(Math.max(...moved)).toBeLessThan(3 * RECESS_M);
});

test('a dome is rounded, its flat neighbours are not', () => {
  const sides = 16;
  const positions: number[] = [],
    indices: number[] = [];
  const corner = (ring: number, i: number) => {
    const a = (i / sides) * 2 * Math.PI,
      r = Math.cos(ring * 0.5);
    return [Math.cos(a) * r, Math.sin(ring * 0.5), Math.sin(a) * r];
  };
  for (let ring = 0; ring < 2; ring++)
    for (let i = 0; i < sides; i++) {
      const quad = [
        corner(ring, i),
        corner(ring + 1, i),
        corner(ring + 1, i + 1),
        corner(ring, i + 1),
      ];
      const first = positions.length / 3;
      positions.push(...quad.flat());
      indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
  const part: RepairPart = {
    material: 'church_gold',
    positions: new Float32Array(positions),
    normals: new Float32Array(positions.length),
    indices: new Uint16Array(indices),
    values: [0, 0, 0, 1, 1, 1],
  };
  smoothDomes(part);
  // On a unit sphere the normal of the middle ring is close to the position itself.
  for (let v = 0; v < positions.length / 3; v++) {
    if (Math.abs(positions[v * 3 + 1]! - Math.sin(0.5)) > 1e-6) continue;
    let dot = 0;
    for (let axis = 0; axis < 3; axis++)
      dot += part.normals[v * 3 + axis]! * positions[v * 3 + axis]!;
    expect(dot).toBeGreaterThan(0.97);
  }
});

test('the parts of a GLB are views of it; a broken or foreign tile is left alone', () => {
  const { json, bin } = triangle();
  expect(glbRepairParts(glbOf(json, bin))).toEqual([]);
  json.materials![0]!.name = 'brick_red_tex';
  const glb = glbOf(json, bin);
  const [part] = glbRepairParts(glb);
  expect(part!.positions.buffer).toBe(glb);
  expect([...part!.indices]).toEqual([0, 1, 2]);
  expect(Array.from(part!.values)).toEqual([0, 0, 0, 1, 1, 1]);
  const broken = new Uint8Array([1, 2, 3]).buffer;
  expect(repairTileBuffer(broken)).toBe(broken);
});
