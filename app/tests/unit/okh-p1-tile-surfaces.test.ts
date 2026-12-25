import { expect, test } from 'bun:test';
import { planTileSurfaces, tileSurfaceBuffers } from '../../src/render/tile-surfaces';
import { planTileBatches } from '../../src/render/tile-batches';
import { TileFlag, type TilePart } from '../../src/render/tile-binary';
import { surfaceHeightAt } from '../../src/drive/surface-arrays';

function part(material: string): TilePart {
  return {
    name: 'static/okhtyrka/' + material,
    material,
    surface: 0,
    flags: TileFlag.packed,
    positions: new Int16Array([
      -32768, 100, -32767, 10, 12345, 100, -32767, 11, -32767, 100, 32767, 12,
    ]),
    normals: new Int8Array(12),
    indices: new Uint16Array([0, 1, 2]),
    uv: null,
    image: null,
    values: new Float32Array([10, 2, 12, 4, 4, 4, 1, 1, 1, 1, 0, 0, 0, 0, 0]),
  };
}

test('SNORM stride, clamping and intermediate rounding precede independent axis transforms', () => {
  const p = part('region_road_minor');
  p.values.set([-8, 3, -32, 7, 5, 13]);
  const { ground, water } = planTileSurfaces([p], []);
  expect(water).toBeNull();
  expect(ground!.bounds).toEqual({
    minX: -15,
    maxX: -8 + 7 * Math.fround(12345 / 32767),
    minZ: -45,
    maxZ: -19,
  });
  expect(surfaceHeightAt(ground!, -14, -32)).toBe(Math.fround(3 + 5 * Math.fround(100 / 32767)));
});

test('only final representative selects the entire world-space batch', () => {
  const parts = [part('house_path'), part('bridge_wall')];
  parts[1]!.values[1] = 8;
  for (const order of [parts, [...parts].reverse()]) {
    const batches = planTileBatches(order);
    expect(batches).toHaveLength(1);
    const { ground } = planTileSurfaces(order, batches);
    if (order[0]!.material === 'house_path') {
      expect(ground!.triangles).toEqual(batches[0]!.positions);
      expect(surfaceHeightAt(ground!, 7, 9)).toBe(batches[0]!.positions[10]!);
    } else expect(ground).toBeNull();
  }
});

test('explicit empty layers and independent transferable arrays for ground and water', () => {
  const empty = planTileSurfaces([], []);
  expect([empty.ground, empty.water]).toEqual([null, null]);
  expect(tileSurfaceBuffers(empty)).toEqual([]);
  const p = part('road_concrete');
  p.name = 'static/water-edge';
  const plan = planTileSurfaces([p], []);
  const buffers = tileSurfaceBuffers(plan);
  expect(new Set(buffers).size).toBe(11);
  const copy = structuredClone(plan, { transfer: buffers });
  expect(tileSurfaceBuffers(copy)).toHaveLength(11);
  expect(p.positions.byteLength).toBeGreaterThan(0);
  expect(plan.ground!.triangles.byteLength).toBe(0);
  expect(plan.water!.refs.byteLength).toBe(0);
});

test('limits repeated index expansion and rejects nonfinite world geometry', () => {
  const p = part('water');
  p.indices = new Uint16Array(3000003);
  expect(() => planTileSurfaces([p], [])).toThrow(RangeError);
  p.indices = new Uint16Array([0, 1, 2]);
  p.values[2] = Infinity;
  expect(() => planTileSurfaces([p], [])).toThrow(RangeError);
});

function zone(material: string) {
  const p = part(material);
  p.image = 'atlases/0123456789abcdef.webp';
  p.uv = new Float32Array(6);
  return p;
}

test('zone signatures keep singleton cells first and interleave retained batches by first row', () => {
  const lone = zone('green_far');
  lone.values[0] = 36;
  const parts = [
    zone('green_first'),
    part('house_path'),
    lone,
    zone('ground_second'),
    part('bridge_wall'),
  ];
  for (const order of [parts, [parts[1]!, parts[0]!, ...parts.slice(2)]]) {
    const plan = planTileSurfaces(order, planTileBatches(order));
    const { members, triangleCount } = plan.groundSignature;
    expect(triangleCount).toBe(5);
    expect(members).toHaveLength(3);
    expect(members[0]!.name).toBe(lone.name);
    const first = order.indexOf(parts[0]!);
    expect(members[first + 1]).toEqual({
      zoneRows: [first, 3],
      batchTile: 't0_0',
      name: 'outdoor/batch/t0_0/',
      material: 'outdoor-batch/[ground:zone]/green_first/',
      vertices: 6,
      indices: 6,
      world: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    });
    expect(members[2 - first]!.material.startsWith('outdoor-batch/house_path/')).toBe(true);
    expect(plan.ground!.triangles[0]).toBe(32);
  }
});

test('merged zones round world vertices before projection and bounds even across exporter bucket', () => {
  const a = zone('ground_a'),
    b = zone('green_b');
  for (const p of [a, b]) p.name = 'static/okhtyrka/c-2_1/' + p.material;
  a.values[0] = 8192;
  a.positions = new Int16Array([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 32767, 0]);
  expect(planTileSurfaces([a], []).groundSignature.triangleCount).toBe(1);
  const plan = planTileSurfaces([a, b], []);
  expect(plan.groundSignature.triangleCount).toBe(1);
  expect(plan.groundSignature.members[0]!.batchTile).toBe('c-2_1');
  expect(plan.ground!.bounds.maxX).toBe(Math.fround(10 + 4 * Math.fround(12345 / 32767)));
});

test('unknown atlas, differing texture state and unsafe transforms retain raw surfaces', () => {
  for (const change of [
    (p: TilePart) => (p.image = 'atlases/0123456789abcdef.png'),
    (p: TilePart) => (p.values[9] = 0.5),
    (p: TilePart) => (p.values[4] = 3),
    ...[TileFlag.repeatU, TileFlag.repeatV, TileFlag.mask, TileFlag.twoSided].map(
      flag => (p: TilePart) => (p.flags |= flag),
    ),
  ]) {
    const a = zone('ground_one'),
      b = zone('ground_two');
    change(b);
    expect(planTileSurfaces([a, b], []).groundSignature.members.map(m => m.name)).toEqual([
      a.name,
      b.name,
    ]);
  }
  const p = zone('green_unknown');
  p.image = new Uint8Array(8);
  expect(planTileSurfaces([p, p], []).groundSignature.members).toHaveLength(2);
});

test('a nonuniform peer that can join the same late merge prevents partial prediction', () => {
  const parts = [zone('green_first'), zone('ground_other'), zone('green_last')];
  parts[1]!.values[4] = 2;
  expect(planTileSurfaces(parts, []).groundSignature.members.map(m => m.name)).toEqual(
    parts.map(p => p.name),
  );
});

function asphalt(material: string) {
  const p = zone(material);
  p.flags |= TileFlag.repeatU | TileFlag.repeatV;
  return p;
}

function plainRoad(material: string) {
  const p = part(material);
  p.flags = TileFlag.twoSided;
  p.positions = new Float32Array([0, 0, 0, 0.3, 0, 0, 0, 0, 1]);
  p.normals = new Float32Array(9);
  p.values.set([-33, 5, -4, 3, 3, 3]);
  return p;
}

test('ordinary roads follow survivors and retain first-member order and family markers', () => {
  const parts = [
    plainRoad('road_concrete'),
    asphalt('road_minor'),
    asphalt('road_dirt'),
    plainRoad('region_road_major'),
    asphalt('road_service'),
  ];
  const originals = parts.map(p => p.positions.slice());
  const plan = planTileSurfaces(parts, planTileBatches(parts));
  expect(parts.map(p => p.positions)).toEqual(originals);
  expect(
    plan.groundSignature.members.map(m => [
      m.material,
      m.zoneRows,
      m.batchTile,
      m.vertices,
      m.indices,
    ]),
  ).toEqual([
    ['road_dirt', undefined, null, 3, 3],
    ['outdoor-batch/road_concrete/', [0, 3], 't-2_-1', 6, 6],
    ['outdoor-batch/[ground:asphalt-road]/road_minor/', [1, 4], 't0_0', 6, 6],
  ]);
});

test('Float32 ordinary merge rounds negative bounds without writing to packet views', () => {
  const parts = [plainRoad('region_road_major'), plainRoad('house_path')];
  const before = parts.map(p => p.positions.slice());
  const plan = planTileSurfaces(parts, []);
  expect(parts.map(p => p.positions)).toEqual(before);
  expect(plan.ground!.bounds.maxX).toBe(Math.fround(-33 + 3 * Math.fround(0.3)));
  expect(plan.groundSignature.members).toHaveLength(1);
});

test('uncertain road groups keep raw order including peers with incompatible storage', () => {
  const a = asphalt('road_major'),
    b = asphalt('road_service');
  const plain = plainRoad('house_path'),
    other = plainRoad('road_concrete');
  const packed = part('region_road_minor');
  packed.flags |= TileFlag.twoSided;
  packed.values.set(plain.values);
  for (const parts of [
    [a, { ...b, image: 'atlases/0123456789abcdef.jpg' }],
    ...[TileFlag.repeatU, TileFlag.repeatV, TileFlag.twoSided, TileFlag.mask].map(flag => [
      a,
      { ...b, flags: b.flags ^ flag },
    ]),
    [a, { ...b, flags: b.flags | TileFlag.shortUv, uv: new Uint16Array(6) }, asphalt('road_minor')],
    [plain, packed, other],
    [plain, plainRoad('bridge_wall'), other],
    [plain, plain, other],
    [a, b, asphalt('road_major')],
    [plain, { ...other, flags: 0 }],
  ]) {
    const raw = parts.map(p => p.name).filter(name => !name.endsWith('/bridge_wall'));
    expect(planTileSurfaces(parts, []).groundSignature.members.map(m => m.name)).toEqual(raw);
  }
});
