// The tool that shows new landmark models in a copy of the map package.
import { describe, expect, test } from 'bun:test';
import {
  centroid,
  distanceTo,
  groundAlong,
  longAxis,
  outlineOf,
  terrainAt,
  type Point,
} from '../../tools/landmarks/footprint';
import { readTile } from '../../src/render/city/page-source';
import { editTile } from '../../tools/landmarks/tile-edit';

const HOUSE: Point[] = [
  [0, 0],
  [20, 0],
  [20, 8],
  [0, 8],
];
const turned = (angle: number): Point[] =>
  HOUSE.map(([x, z]) => [
    x * Math.cos(angle) - z * Math.sin(angle),
    x * Math.sin(angle) + z * Math.cos(angle),
  ]);

describe('the footprint of a landmark', () => {
  test('has its centre and long axis, however the outline runs', () => {
    expect(centroid(HOUSE)).toEqual([10, 4]);
    expect(centroid([...HOUSE].reverse())).toEqual([10, 4]);
    expect(longAxis(turned(0.4))).toBeCloseTo(0.4);
    expect(longAxis(turned(0.4 + Math.PI))).toBeCloseTo(0.4);
  });
  test('comes from the largest outer ring', () => {
    const ring = (size: number) =>
      [0, 1, 2, 3, 0].map(k => ({
        lat: 50.3 + (k > 1 ? size : 0),
        lon: 34.9 + (k === 1 || k === 2 ? size : 0),
      }));
    const members = [
      { role: 'inner', geometry: ring(0.01) },
      { role: 'outer', geometry: ring(0.001) },
      { role: 'outer', geometry: ring(0.002) },
    ];
    const outline = outlineOf({ id: 1, members });
    expect(outline).toHaveLength(4);
    expect(Math.abs(outline[1]![0] - outline[0]![0])).toBeCloseTo(142, 0);
  });
  test('knows what is inside it and how far the rest is', () => {
    expect(distanceTo(HOUSE, 5, 5)).toBe(0);
    expect(distanceTo(HOUSE, 23, 12)).toBeCloseTo(5);
  });
});

test('the ground is the drawn one: cells cut from north-west to south-east', () => {
  const terrain = {
    x0: 0,
    z0: 0,
    cell: 20,
    heights: [
      [0, 0, 0],
      [0, 10, 10],
      [0, 10, 10],
    ],
  };
  expect(terrainAt(terrain, 10, 10)).toBeCloseTo(5);
  expect(terrainAt(terrain, 20, 0)).toBeCloseTo(0);
  const [low, high] = groundAlong(HOUSE, terrain);
  expect(low).toBe(0);
  expect(high).toBeGreaterThan(3);
});

/** A file with one node of upright quads per material, each quad from (x, z) to (x2, z2). */
function file(walls: Record<string, readonly (readonly number[])[]>): ArrayBuffer {
  const floats: number[] = [];
  const indices: number[] = [];
  const accessors: object[] = [];
  const names = Object.keys(walls);
  const spans = names.map(name => {
    const first = floats.length / 6;
    const from = indices.length;
    walls[name]!.forEach(([x, z, x2, z2], q) => {
      for (const [px, py, pz] of [
        [x, 0, z],
        [x2, 0, z2],
        [x2, 4, z2],
        [x, 4, z],
      ])
        floats.push(px!, py!, pz!, 0, 0, 1);
      indices.push(...[0, 1, 2, 0, 2, 3].map(k => q * 4 + k));
    });
    return { first, count: floats.length / 6 - first, from, indices: indices.length - from };
  });
  const vertexBytes = floats.length * 4;
  spans.forEach(({ first, count, from, indices: n }) => {
    accessors.push(
      { bufferView: 0, byteOffset: first * 24, componentType: 5126, count, type: 'VEC3' },
      { bufferView: 0, byteOffset: first * 24 + 12, componentType: 5126, count, type: 'VEC3' },
      { bufferView: 1, byteOffset: from * 4, componentType: 5125, count: n, type: 'SCALAR' },
    );
  });
  const json = JSON.stringify({
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: names.map((_, i) => i) }],
    nodes: names.map((name, i) => ({ name: `node_${name}`, mesh: i })),
    meshes: names.map((_, i) => ({
      primitives: [
        { attributes: { POSITION: i * 3, NORMAL: i * 3 + 1 }, indices: i * 3 + 2, material: i },
      ],
    })),
    materials: names.map(name => ({ name })),
    accessors,
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: vertexBytes, byteStride: 24 },
      { buffer: 0, byteOffset: vertexBytes, byteLength: indices.length * 4 },
    ],
    buffers: [{ byteLength: vertexBytes + indices.length * 4 }],
  });
  const text = new TextEncoder().encode(json.padEnd(Math.ceil(json.length / 4) * 4));
  const out = new Uint8Array(20 + text.length + 8 + vertexBytes + indices.length * 4);
  new DataView(out.buffer).setUint32(12, text.length, true);
  out.set(text, 20);
  out.set(new Uint8Array(Float32Array.from(floats).buffer), 28 + text.length);
  out.set(new Uint8Array(Uint32Array.from(indices).buffer), 28 + text.length + vertexBytes);
  return out.buffer;
}

test('the new building takes the place of the old one, neighbours and fences stay', () => {
  // The old house has a yard inside its angle: the middle of its box is not over its walls.
  const tile = file({
    brick_white: [
      [0, 0, 20, 0],
      [20, 0, 20, 8],
      [60, 0, 80, 0],
    ],
    fence_iron: [[0, 1, 20, 1]],
    roof_red: [[0, 8, 20, 8]],
  });
  const light = file({ brick_red__ffffff: [[-10, 0, 10, 0]] });
  const place = { x: 10, y: 5, z: 4, yaw: 0 };
  const { glb, removed, added } = editTile(tile, [{ id: 'museum', place, outline: HOUSE, light }]);
  expect([removed, added]).toEqual([6, 2]);
  const { parts } = readTile(glb.buffer as ArrayBuffer);
  expect(parts.map(({ node }) => node)).toEqual([
    'node_brick_white',
    'node_fence_iron',
    'hero_lod_museum',
  ]);
  const [neighbour, , museum] = parts;
  expect([...neighbour!.indices].map(i => neighbour!.positions[i * 3]!)).toContain(60);
  expect([...museum!.positions.slice(0, 3)]).toEqual([0, 5, 4]);
  expect(museum!.ambient![0]).toBe(255);
});
