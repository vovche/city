import { triangle } from './tile-binary-fixture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { makeTilePacket } from '../../src/render/tile-pack';
import { importBinaryTile } from '../../src/render/tile-render';
import { applyClassicLook } from '../../src/render/classic-look';
import { bindPreparedBatch } from '../../src/render/prepared-batch';
import { TileBudget } from '../../src/render/tile-budget';
import { planTileBatches } from '../../src/render/tile-batches';
import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { createSurfaceIndex } from '../../src/drive/surface-index';
import { createWaterField, waterTrianglesFromMeshes } from '../../src/drive/water-field';
import { surfaceHeightAt } from '../../src/drive/surface-arrays';
import { readBinaryTile, TileFlag, type TilePart } from '../../src/render/tile-binary';
import { planTileSurfaces } from '../../src/render/tile-surfaces';
import { matchTileSurfaces } from '../../src/render/surface-match';
import {
  mergeOutdoorBatches,
  mergeOutdoorBatchesIncremental,
} from '../../src/render/outdoor-batches';

function fixture() {
  const engine = new NullEngine(),
    scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const parts: TilePart[] = ['sidewalk', 'region_water'].map((material, surface) => ({
    name: 'static/okhtyrka/' + material,
    material,
    surface,
    flags: 0,
    uv: null,
    image: null,
    positions: new Float32Array([0, 0, 0, 1, 1, 0, 0, 2, 1]),
    normals: new Float32Array(9),
    indices: new Uint16Array([0, 1, 2]),
    values: new Float32Array([-32, surface, -8, 8, 2, 4]),
  }));
  const meshes = parts.map(p => {
    const m = new Mesh(p.name, scene);
    m.material = new StandardMaterial(p.surface ? 'water' : p.material, scene);
    m.setVerticesData('position', p.positions as Float32Array);
    m.setVerticesData('normal', p.normals as Float32Array);
    m.setIndices(p.indices);
    m.position.set(-32, p.surface, -8);
    m.scaling.set(8, 2, 4);
    return m;
  });
  return { engine, scene, parts, meshes, plan: planTileSurfaces(parts, []) };
}

test('float ground and post-look water match live extraction without geometry reads', () => {
  const { engine, meshes, plan } = fixture();
  try {
    const ground = createSurfaceIndex(),
      water = createWaterField();
    ground.addTile('a', meshes);
    water.addTile('a', waterTrianglesFromMeshes(meshes));
    for (const mesh of meshes)
      mesh.getVerticesData = mesh.getIndices = () => {
        throw Error('geometry read');
      };
    const result = matchTileSurfaces(plan, meshes);
    for (const x of [-33, -32, -31, -28, -24, -23]) {
      expect(surfaceHeightAt(result.ground!, x, -8)).toBe(ground.heightAt(x, -8));
      expect(surfaceHeightAt(result.water!, x, -8)).toBe(water.surfaceAt(x, -8));
    }
  } finally {
    engine.dispose();
  }
});

test('stale transforms, counts, names and damaged metadata only reject affected layer', () => {
  const { engine, meshes, plan } = fixture();
  try {
    const road = meshes[0]!;
    road.rotation.y = 0.25;
    expect(matchTileSurfaces(plan, meshes)).toEqual({ water: plan.water });
    road.rotation.y = 0;
    road.setIndices([0, 1, 2, 2, 1, 0]);
    expect(matchTileSurfaces(plan, meshes)).toEqual({ water: plan.water });
    road.setIndices([0, 1, 2]);
    meshes[1]!.name = 'other';
    expect(matchTileSurfaces(plan, meshes)).toEqual({ ground: plan.ground });
    meshes[1]!.name = 'static/okhtyrka/region_water';
    const damaged = structuredClone(plan);
    damaged.groundSignature.members[0]!.world = new Array(16);
    expect(matchTileSurfaces(damaged, meshes)).toEqual({ water: damaged.water });
    Object.assign(plan.groundSignature, { members: [null] });
    expect(matchTileSurfaces(plan, meshes)).toEqual({ water: plan.water });
    expect(matchTileSurfaces(null, meshes)).toEqual({});
    expect(matchTileSurfaces(planTileSurfaces([], []), [])).toEqual({ ground: null, water: null });
  } finally {
    engine.dispose();
  }
});

test('ordinary late merge invalidates ground independently', () => {
  const { engine, scene, parts, meshes } = fixture();
  try {
    const clone = meshes[0]!.clone(meshes[0]!.name);
    const all = [...meshes, clone];
    const world = { staticMeshes: all, outdoorMeshes: all, outdoorRevision: 0 };
    const plan = planTileSurfaces([...parts, parts[0]!], []);
    expect(mergeOutdoorBatches(scene, world).merged).toBe(2);
    expect(matchTileSurfaces(plan, world.staticMeshes)).toEqual({ water: plan.water });
  } finally {
    engine.dispose();
  }
});

test('prepared representative matches after final merge behind raw survivors', async () => {
  const { engine, scene, parts, meshes } = fixture();
  try {
    const packed = ['house_path', 'bridge_wall'].map((material, i) => ({
      ...parts[0]!,
      material,
      name: 'static/okhtyrka/' + material,
      flags: TileFlag.packed,
      positions: new Int16Array([-32768, 0, 0, 0, 32767, 0, 0, 0, 0, 0, 32767, 0]),
      normals: new Int8Array(12),
      values: new Float32Array([4, i, 4, 2, 2, 2, 1, 1, 1, 1, 0, 0, 0, 0, 0]),
    }));
    const rows = [...packed, ...parts],
      batches = planTileBatches(rows);
    const bound: Mesh[] = [];
    bindPreparedBatch(scene, batches[0]!, rows[0]!, bound, []);
    const all = [...bound, ...meshes];
    const world = { staticMeshes: all, outdoorMeshes: all, outdoorRevision: 0 };
    await mergeOutdoorBatchesIncremental(
      scene,
      world,
      new TileBudget(scene),
      new Map(all.map(m => [m, true])),
    );
    const plan = planTileSurfaces(rows, batches);
    const live = createSurfaceIndex();
    live.addTile('a', world.staticMeshes);
    expect(matchTileSurfaces(plan, world.staticMeshes).ground).toBe(plan.ground);
    expect(plan.ground).toEqual(live.captureTile!('a'));
    bound[0]!.name = 'outdoor/batch/' + batches[0]!.tile + '/999';
    expect(matchTileSurfaces(plan, world.staticMeshes)).toEqual({ water: plan.water });
  } finally {
    engine.dispose();
  }
});

type ZoneChange =
  'foreign row' | 'texture change' | 'mixed visibility' | ((meshes: Mesh[]) => void);

async function zoneFixture(
  preparedBatches: unknown,
  change?: ZoneChange,
  family: 'zone' | 'asphalt-road' | 'none' = 'zone',
) {
  const plain = family === 'none';
  const { json, bin } = triangle(!plain);
  const names = plain
    ? ['road_concrete', 'region_road_major']
    : family === 'zone'
      ? ['green_field', 'ground_bank']
      : ['road_minor', 'road_service'];
  json.materials = names.map(name => ({
    name,
    doubleSided: plain,
    pbrMetallicRoughness: plain ? {} : { baseColorTexture: { index: 0 } },
  }));
  for (const [i, mesh] of json.meshes!.entries()) {
    mesh.primitives[0]!.material = i;
    json.nodes![i]!.name = 'static/okhtyrka/c1_2/' + json.materials![i]!.name;
    if (plain) {
      delete mesh.primitives[0]!.attributes.TEXCOORD_0;
      continue;
    }
    Object.assign(json.accessors![i]!, { componentType: i ? 5120 : 5122, normalized: true });
    json.bufferViews![i]!.byteStride = i ? 4 : 8;
  }
  if (plain) new Float32Array(bin.buffer, 0, 9).set([-1, 0, 0, 1, 0, 0, 0, 0, 1]);
  else {
    new Int16Array(bin.buffer, 0, 12).set([-32767, 0, 0, 0, 32767, 0, 0, 0, 0, 0, 32767, 0]);
    new Int8Array(bin.buffer, 36, 12).set([0, 127, 0, 0, 0, 127, 0, 0, 0, 127, 0, 0]);
  }
  const packet = makeTilePacket(json, bin.length)!;
  packet.body.set(bin);
  const plan = planTileSurfaces(readBinaryTile(packet.buffer), []);
  expect(plan.groundSignature.members[0]!.zoneRows).toEqual([0, 1]);
  const engine = new NullEngine(),
    scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  try {
    const atlas = new Texture(null, scene);
    const source = {
      url: 'tile',
      resolve: async (uri: string) => uri,
      shared: () => atlas,
      preparedBatches,
    };
    const chunk = await importBinaryTile(scene, packet.buffer, source);
    const meshes = chunk.meshes.slice(1);
    if (change === 'foreign row') {
      const other = packet.buffer.slice(0);
      readBinaryTile(other)[1]!.values[1] = 9;
      meshes[1] = (await importBinaryTile(scene, other, source)).meshes[2]!;
    }
    applyClassicLook(scene, { reconfigure: fn => fn() });
    if (change === 'texture change') {
      const texture = plain ? new Texture(null, scene) : null;
      for (const mesh of meshes) (mesh.material as StandardMaterial).diffuseTexture = texture;
    }
    if (typeof change === 'function') change(meshes);
    const world = { staticMeshes: meshes, outdoorMeshes: meshes, outdoorRevision: 0 };
    await mergeOutdoorBatchesIncremental(
      scene,
      world,
      new TileBudget(scene),
      new Map(meshes.map((m, i) => [m, change !== 'mixed visibility' || i === 0])),
    );
    // A texture without UVs prevents the renderer from merging the plain roads.
    const split = change === 'mixed visibility' || (plain && change === 'texture change');
    expect(world.staticMeshes).toHaveLength(split ? 2 : 1);
    const live = createSurfaceIndex();
    live.addTile('a', world.staticMeshes);
    const batch = world.staticMeshes[0]!;
    batch.getIndices = batch.getVerticesData = () => {
      throw Error('geometry read');
    };
    return {
      plan,
      batch,
      live: live.captureTile!('a'),
      match: () => matchTileSurfaces(plan, world.staticMeshes),
    };
  } catch (error) {
    engine.dispose();
    throw error;
  }
}

test('approved zone merge matches only exact ordered source rows and final material', async () => {
  const { plan, batch, live, match } = await zoneFixture([]);
  try {
    expect(plan.ground).toEqual(live);
    expect(match().ground).toBe(plan.ground);
    const member = plan.groundSignature.members[0]!;
    for (const zoneRows of [[1, 0], [0, 2], [0], undefined]) {
      member.zoneRows = zoneRows;
      expect(match()).toEqual({ water: null });
    }
    member.zoneRows = [0, 1];
    for (const patch of [
      { batchTile: 'c1_3' },
      { name: 'outdoor/batch/' },
      { material: 'outdoor-batch/' },
    ]) {
      const damaged = structuredClone(plan);
      Object.assign(damaged.groundSignature.members[0]!, patch);
      expect(matchTileSurfaces(damaged, [batch])).toEqual({ water: null });
    }
    expect(match().ground).toBe(plan.ground);
    batch.material!.name += 'changed';
    expect(match()).toEqual({ water: null });
  } finally {
    batch.getEngine().dispose();
  }
});

test('unknown, substituted, transformed or reordered zone sources fall back', async () => {
  for (const [approval, change] of [
    [undefined],
    [{}],
    [[], 'foreign row'],
    [
      [],
      m => {
        m[1] = m[1]!.clone(m[1]!.name);
      },
    ],
    [
      [],
      m => {
        m[1]!.position.y++;
      },
    ],
    [[], m => m.reverse()],
    [
      [],
      m => {
        m[1]!.setIndices([2, 1, 0]);
      },
    ],
    [
      [],
      m => {
        m[1]!.setVerticesData('position', new Float32Array(9));
      },
    ],
    [
      [],
      m => {
        m[1]!.material!.name = 'ground_other';
      },
    ],
    [
      [],
      m => {
        m[1]!.name = 'static/okhtyrka/c1_2/ground_other';
      },
    ],
    [
      [],
      m => {
        (m[1]!.material as StandardMaterial).diffuseTexture!.wrapU++;
      },
    ],
  ] as [unknown, ZoneChange?][]) {
    const { batch, match } = await zoneFixture(approval, change);
    try {
      expect(match()).toEqual({ water: null });
    } finally {
      batch.getEngine().dispose();
    }
  }
});

for (const family of ['asphalt-road', 'none'] as const) {
  test(`roads (${family}) match only verified final batches`, async () => {
    const { plan, batch, live, match } = await zoneFixture([], undefined, family);
    try {
      expect(live).not.toBeNull();
      expect(plan.ground).toEqual(live);
      expect(match().ground).toBe(plan.ground);
      const member = plan.groundSignature.members[0]!;
      expect(member.vertices).toBe(6);
      member.vertices--;
      expect(match()).toEqual({ water: null });
      member.vertices++;
      member.zoneRows = [1, 0];
      expect(match()).toEqual({ water: null });
      member.zoneRows = [0, 1];
      batch.metadata.cityLayer = 'ground';
      expect(match()).toEqual({ water: null });
      batch.metadata.cityLayer = 'roads';
      const material = batch.material as StandardMaterial;
      material.diffuseTexture = family === 'none' ? new Texture(null, batch.getScene()) : null;
      expect(match()).toEqual({ water: null });
    } finally {
      batch.getEngine().dispose();
    }
  });
  test(`roads (${family}) reject unapproved or changed inputs`, async () => {
    for (const change of [
      undefined,
      'foreign row',
      m => {
        m[1]!.position.x++;
      },
      m => {
        m[1]!.setIndices([2, 1, 0]);
      },
      'texture change',
      'mixed visibility',
      m => m.reverse(),
    ] as (ZoneChange | undefined)[]) {
      const { batch, match } = await zoneFixture(change ? [] : undefined, change, family);
      try {
        expect(match()).toEqual({ water: null });
      } finally {
        batch.getEngine().dispose();
      }
    }
  });
}
