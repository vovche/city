import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { applyClassicLook } from '../../src/render/classic-look';
import { mergeOutdoorBatchesIncremental } from '../../src/render/outdoor-batches';
import { readBinaryTile } from '../../src/render/tile-binary';
import { TileBudget } from '../../src/render/tile-budget';
import { makeTilePacket } from '../../src/render/tile-pack';
import { importBinaryTile } from '../../src/render/tile-render';
import {
  planTileBatches,
  preparedBatchBuffers,
  validPreparedBatches,
} from '../../src/render/tile-batches';
import { isLegacyGlbTreeMesh } from '../../src/render/volumetric-trees';
import { triangle } from './tile-binary-fixture';

function packet() {
  const { json, bin } = triangle();
  for (const node of json.nodes!) {
    node.name = 'static/okhtyrka/lamp_frame';
    node.translation = [-32, 0, -0.1];
    node.scale = [2.7, 2.7, 2.7];
  }
  json.materials = [
    {
      name: 'lamp_frame',
      doubleSided: true,
      pbrMetallicRoughness: { baseColorFactor: [0.21, 0.5, 1, 1] },
    },
  ];
  for (const mesh of json.meshes!) delete mesh.primitives[0]!.attributes.TEXCOORD_0;
  for (const i of [0, 1]) {
    Object.assign(json.accessors![i]!, { componentType: i ? 5120 : 5122, normalized: true });
    json.bufferViews![i]!.byteStride = i ? 4 : 8;
  }
  new Int16Array(bin.buffer, 0, 12).set([-32768, 0, 0, 0, 32767, 0, 0, 0, 523, 808, 0, 0]);
  new Int8Array(bin.buffer, 36, 12).set([-128, 0, 0, 0, 0, 49, 0, 0, 0, 0, 127, 0]);
  new Uint16Array(bin.buffer, 96, 3).set([2, 1, 0]);
  const result = makeTilePacket(json, bin.length)!;
  result.body.set(bin);
  return result.buffer;
}

test('worker group matches the hidden classic merge, including rounded SNORM, tint and winding', async () => {
  const buffer = packet();
  const batches = planTileBatches(readBinaryTile(buffer));
  expect(batches).toHaveLength(1);
  const b = batches[0]!;
  expect(b.tile).toBe('t-1_-1');
  expect([...b.indices]).toEqual([2, 1, 0, 5, 4, 3]);
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  try {
    const { meshes } = await importBinaryTile(scene, buffer, {
      url: 'tile',
      resolve: async uri => uri,
    });
    applyClassicLook(scene, { reconfigure: fn => fn() });
    const sources = meshes.slice(1);
    const world = { staticMeshes: sources, outdoorMeshes: sources, outdoorRevision: 0 };
    await mergeOutdoorBatchesIncremental(
      scene,
      world,
      new TileBudget(scene, () => Infinity),
      new Map(sources.map(m => [m, true])),
    );
    expect(world.outdoorMeshes).toHaveLength(1);
    const mesh = world.outdoorMeshes[0]!;
    expect(mesh.material!.name).toBe('outdoor-batch/lamp_frame/' + b.key);
    expect(mesh.getVerticesData('position')).toEqual(b.positions);
    expect(mesh.getVerticesData('normal')).toEqual(b.normals);
    expect(mesh.getVerticesData('color')).toEqual(b.colors);
    // The merge packs a small batch into 16 bits; the plan always counts in 32.
    expect(mesh.getIndices()).toBeInstanceOf(Uint16Array);
    expect([...mesh.getIndices()!]).toEqual([...b.indices]);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

function part(material: string, x = 0, z = 0) {
  const p = readBinaryTile(packet())[0]!;
  p.material = material;
  p.name = 'static/okhtyrka/' + material;
  p.values.set([x, 0, z]);
  return p;
}

test('preserves first-row and vertex order across layers, fallback names and exact cell edges', () => {
  const parts = [
    part('mystery', 32, -32),
    part('lamp_a', 32, -32),
    part('lamp_b', 63, -31),
    part('brick', 40, -5),
    part('lamp_c', 31, -33),
    part('lamp_d', 31, -33),
    part('lamp_single'),
  ];
  parts[3]!.values[6] = 0;
  const batches = planTileBatches(parts);
  expect(batches.map(b => [b.layer, b.tile, b.rows])).toEqual([
    ['buildings', 't1_-1', [0, 3]],
    ['props', 't1_-1', [1, 2]],
    ['props', 't0_-2', [4, 5]],
  ]);
  expect(batches[0]!.colors[12]).toBe(0);
  expect(batches[0]!.colors[0]).toBeGreaterThan(0);
});

for (const treeFirst of [true, false]) {
  test(`legacy tree visibility stays independent with tree ${treeFirst ? 'first' : 'last'}`, () => {
    for (const suffix of [
      'region_tree',
      'region_tree2',
      'region_tree-a',
      'tree_canopy',
      'tree_trunk',
      'tree_birch',
      'foliage_tree',
    ]) {
      const tree = part('brick_' + suffix);
      const walls = [part('brick'), part('window_frame')];
      const parts = treeFirst ? [tree, ...walls] : [...walls, tree];
      const hidden = parts.map(p =>
        isLegacyGlbTreeMesh({ name: p.name, material: { name: p.material } }),
      );
      expect(hidden).toEqual(treeFirst ? [true, false, false] : [false, false, true]);
      const batches = planTileBatches([...parts, part('lamp_a'), part('lamp_b')]);
      expect(batches.map(b => b.rows)).toEqual([[3, 4]]);
    }
  });
}

test('declines the complete family for unsupported members that can still merge', () => {
  const good = [part('brick'), part('window_frame'), part('lamp_a'), part('lamp_b')];
  const float = part('glass');
  float.flags = 4;
  float.positions = new Float32Array(9);
  float.normals = new Float32Array(9);
  const emissive = part('door_glow'),
    scaled = part('glass'),
    alpha = part('glass');
  emissive.values[12] = 1;
  scaled.values[4] = 1;
  alpha.values[9] = 0.8;
  for (const bad of [
    float,
    emissive,
    scaled,
    alpha,
    { ...part('brick'), name: 'static/asset/brick' },
  ]) {
    expect(planTileBatches([...good, bad]).map(b => b.rows)).toEqual([[2, 3]]);
  }
});

test('leaves special surfaces, invalid transforms and noncanonical names on the original path', () => {
  for (const material of [
    'car_blue',
    'tree_canopy',
    'grass',
    'foliage',
    'water',
    'region_water',
    'roof_flat',
    'road_marking',
    'path',
    'road_major',
    'sidewalk',
    'ground_earth',
    'hero_lod_a',
  ]) {
    expect(planTileBatches([part(material), part(material)])).toEqual([]);
  }
  const p = part('brick');
  for (const bad of [
    { ...p, flags: 13 },
    { ...p, uv: new Float32Array(6) },
    { ...p, image: 'atlas' },
    { ...p, name: 'hero_lod_house' },
    { ...p, name: 'static/okhtyrka/other' },
  ]) {
    expect(planTileBatches([bad, bad])).toEqual([]);
  }
  p.values.set([-1, -1, -1], 3);
  expect(planTileBatches([p, p])).toEqual([]);
});

test('transfer detaches only owned arrays and validation rejects partial, aliased and malformed output', () => {
  const buffer = packet(),
    parts = readBinaryTile(buffer);
  const plan = planTileBatches(parts);
  const transfer = preparedBatchBuffers([...plan, ...plan]);
  expect(transfer).toHaveLength(4);
  expect(transfer.includes(buffer)).toBe(false);
  const received = structuredClone(plan, { transfer });
  expect(plan[0]!.positions.length).toBe(0);
  expect(readBinaryTile(buffer)).toHaveLength(2);
  expect(validPreparedBatches(parts, received)).toBe(true);
  const b = received[0]!;
  for (const bad of [
    { rows: [0, 0] },
    { key: 'wrong' },
    { indices: new Uint16Array(6) },
    { positions: b.normals },
    { positions: new Float32Array(buffer, 0, 18) },
    { colors: b.colors.subarray(1) },
  ]) {
    expect(validPreparedBatches(parts, [{ ...b, ...bad }])).toBe(false);
  }
});
