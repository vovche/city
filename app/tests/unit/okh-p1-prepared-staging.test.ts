import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Scene } from '@babylonjs/core/scene';
import { applyClassicLook } from '../../src/render/classic-look';
import { mergeOutdoorBatchesIncremental, type BatchStats } from '../../src/render/outdoor-batches';
import { planTileBatches } from '../../src/render/tile-batches';
import { readBinaryTile } from '../../src/render/tile-binary';
import { TileBudget } from '../../src/render/tile-budget';
import { makeTilePacket } from '../../src/render/tile-pack';
import { importBinaryTile } from '../../src/render/tile-render';
import { stageTile } from '../../src/render/world-tile';
import { triangle } from './tile-binary-fixture';

function fixture() {
  const { json, bin } = triangle();
  json.materials = [
    { name: 'lamp_frame', doubleSided: true, pbrMetallicRoughness: {} },
    { name: 'lamp_post', doubleSided: true, pbrMetallicRoughness: {} },
  ];
  for (const [i, mesh] of json.meshes!.entries()) {
    delete mesh.primitives[0]!.attributes.TEXCOORD_0;
    mesh.primitives[0]!.material = i;
    Object.assign(json.accessors![i]!, { componentType: i ? 5120 : 5122, normalized: true });
    json.bufferViews![i]!.byteStride = i ? 4 : 8;
  }
  new Int16Array(bin.buffer, 0, 12).set([-32767, 0, 0, 0, 32767, 0, 0, 0, 0, 32767, 0, 0]);
  new Int8Array(bin.buffer, 36, 12).set([0, 0, 127, 0, 0, 0, 127, 0, 0, 0, 127, 0]);
  const row = (
    mesh: number,
    x: number,
    name = 'static/okhtyrka/' + json.materials![mesh]!.name,
  ) => ({ mesh, name, translation: [x, 0, 1] as [number, number, number] });
  json.nodes = [row(0, 1, 'legacy'), row(1, 34), row(0, 3, 'legacy'), row(0, 36), row(0, 70)];
  json.scenes![0]!.nodes = json.nodes.map((_, i) => i);
  const packet = makeTilePacket(json, bin.length)!;
  packet.body.set(bin);
  const preparedBatches = planTileBatches(readBinaryTile(packet.buffer));
  expect(preparedBatches.map(b => b.rows)).toEqual([[1, 3]]);
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const source = { url: 'tile', resolve: async (uri: string) => uri, preparedBatches };
  const load = () => importBinaryTile(scene, packet.buffer, source);
  return {
    scene,
    source,
    load,
    buffer: packet.buffer,
    dispose() {
      scene.dispose();
      engine.dispose();
    },
  };
}

async function staged(f: ReturnType<typeof fixture>) {
  const chunk = await f.load();
  expect(chunk.meshes).toHaveLength(5);
  const batch = chunk.meshes[2]!;
  expect(batch.material).toBeInstanceOf(StandardMaterial);
  expect(chunk.materials).toHaveLength(2);
  expect(chunk.materials.some(m => m === batch.material)).toBe(true);
  expect(chunk.meshes[4]!.material).toBe(chunk.meshes[1]!.material);
  expect(f.scene.materials.some(m => m.name === 'lamp_post')).toBe(false);
  const meshes = chunk.meshes.slice(1);
  applyClassicLook(f.scene, { reconfigure: fn => fn() });
  const budget = new TileBudget(f.scene, () => 4, { now: () => 0, nextFrame: async () => {} });
  const stage = stageTile('tile', chunk, budget);
  stage.tile.outdoorMeshes = stage.tile.staticMeshes = meshes;
  async function merge() {
    let stats: BatchStats | undefined;
    await stage.prepare(
      mesh => mesh.freezeWorldMatrix(),
      {
        budget,
        isCurrent: () => true,
        removeOld: () => {},
        async prepare({ tile, intended }) {
          stats = await mergeOutdoorBatchesIncremental(f.scene, tile, budget, intended);
          expect(intended.get(batch)).toBe(true);
          return () => {};
        },
      },
      () => true,
    );
    return stats;
  }
  return { batch, stage, meshes, merge };
}

test('retains prepared groups at their merge index across imports and preserves a shared survivor', async () => {
  const f = fixture();
  try {
    for (let n = 0; n < 2; n++) {
      const { batch, stage, meshes, merge } = await staged(f);
      for (let i = 0; i < 6; i++) new PointLight('light', Vector3.Zero(), f.scene);
      const stats = await merge();
      expect(stats).toEqual({ merged: 2, batches: 2, kept: 1 });
      expect(stage.tile.staticMeshes.map(m => m.name)).toEqual([
        meshes[3]!.name,
        'outdoor/batch/t0_0/0',
        'outdoor/batch/t1_0/1',
      ]);
      expect(stage.tile.outdoorMeshes[2]).toBe(batch);
      expect(batch.id).toBe(batch.name);
      expect(batch.metadata).toEqual({ layer: 'okhtyrka', cityLayer: 'props' });
      expect((batch.material as StandardMaterial).maxSimultaneousLights).toBe(
        f.scene.lights.length,
      );
      expect(batch.isVisible).toBe(false);
      expect(batch.getIndices()).toEqual(new Uint32Array([0, 1, 2, 3, 4, 5]));
      stage.reveal();
      expect(batch.isVisible).toBe(true);
      stage.discard();
      for (const m of stage.candidates) m.dispose();
    }
  } finally {
    f.dispose();
  }
});

test('failed merge discards only its own outputs and leaves hidden prepared owners to the stage', async () => {
  const f = fixture();
  try {
    const { batch, stage, meshes, merge } = await staged(f);
    const material = batch.material!;
    meshes[0]!.dispose = () => {
      throw Error('dispose failed');
    };
    try {
      await expect(merge()).rejects.toThrow('dispose failed');
    } finally {
      Reflect.deleteProperty(meshes[0]!, 'dispose');
    }
    expect(batch.isDisposed()).toBe(false);
    expect(batch.isVisible).toBe(false);
    expect(f.scene.materials).toContain(material);
    expect(f.scene.meshes).toHaveLength(5);
    stage.discard();
    expect(batch.isDisposed()).toBe(true);
    expect(stage.candidates.has(material)).toBe(true);
  } finally {
    f.dispose();
  }
});

test('finalize rollback releases prepared resources and malformed data falls back as a unit', async () => {
  const f = fixture();
  try {
    await expect(
      importBinaryTile(f.scene, f.buffer, {
        ...f.source,
        finalize(materials) {
          expect(materials.map(m => m.name)).toEqual(['lamp_frame']);
          throw Error('finalize failed');
        },
      }),
    ).rejects.toThrow('finalize failed');
    expect(f.scene.meshes).toHaveLength(0);
    expect(f.scene.materials).toHaveLength(0);
    expect(f.scene.geometries).toHaveLength(0);
    f.source.preparedBatches[0]!.rows.reverse();
    const chunk = await f.load();
    expect(chunk.meshes).toHaveLength(6);
    expect(chunk.materials.map(m => m.name)).toEqual(['lamp_frame', 'lamp_post']);
  } finally {
    f.dispose();
  }
});
