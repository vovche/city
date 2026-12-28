// Some WebGL 1 drivers only accept 16-bit indices. Three individually valid meshes in the
// same bucket can outgrow that range. A neighbouring small group should still be batched.
import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { applyClassicLook } from '../../src/render/classic-look';
import { mergeOutdoorBatchesIncremental } from '../../src/render/outdoor-batches';
import { planTileBatches } from '../../src/render/tile-batches';
import { readBinaryTile } from '../../src/render/tile-binary';
import { TileBudget } from '../../src/render/tile-budget';
import { makeTilePacket } from '../../src/render/tile-pack';
import { importBinaryTile } from '../../src/render/tile-render';
import { triangle } from './tile-binary-fixture';

function packet(count: number) {
  const { json } = triangle();
  json.materials = [{ name: 'grave_stone', doubleSided: true, pbrMetallicRoughness: {} }];
  delete json.meshes![0]!.primitives[0]!.attributes.TEXCOORD_0;
  json.nodes = [1, 2, 3, 34, 35].map(x => ({
    name: 'static/okhtyrka/grave_stone',
    translation: [x, 0, 1],
    mesh: 0,
  }));
  json.scenes![0]!.nodes = json.nodes.map((_, i) => i);
  const bytes = count * 12; // Eight bytes per packed position, four per normal.
  Object.assign(json.accessors![0]!, { count, componentType: 5122, normalized: true });
  Object.assign(json.accessors![1]!, { count, componentType: 5120, normalized: true });
  Object.assign(json.bufferViews![0]!, { byteLength: count * 8, byteStride: 8 });
  Object.assign(json.bufferViews![1]!, {
    byteOffset: count * 8,
    byteLength: count * 4,
    byteStride: 4,
  });
  json.bufferViews![3]!.byteOffset = bytes;
  json.buffers![0]!.byteLength = bytes + 8;
  const { buffer, body } = makeTilePacket(json, bytes + 8)!;
  // Each triangle names its last three vertices, so an overflow would wrap actual corners.
  new Uint16Array(buffer, body.byteOffset + bytes, 3).set([count - 3, count - 2, count - 1]);
  return buffer;
}

for (const prepared of [false, true]) {
  for (const uintIndices of [false, true]) {
    test(`${prepared ? 'worker' : 'runtime'} batches with ${uintIndices ? '32-bit' : 'only 16-bit'} indices respect the device limit`, async () => {
      for (const count of [21_845, 21_846]) {
        const engine = new NullEngine();
        engine.getCaps().uintIndices = uintIndices;
        const scene = new Scene(engine);
        scene.useRightHandedSystem = true;
        try {
          const buffer = packet(count);
          const preparedBatches = prepared ? planTileBatches(readBinaryTile(buffer)) : undefined;
          if (prepared)
            expect(preparedBatches!.map(b => b.rows)).toEqual([
              [0, 1, 2],
              [3, 4],
            ]);
          const { meshes } = await importBinaryTile(scene, buffer, {
            url: 'tile',
            resolve: async uri => uri,
            preparedBatches,
          });
          const separate = !uintIndices && 3 * count > 65_535;
          const parts = meshes.slice(1);
          // Reject an oversized worker batch before uploading it, keeping the other one.
          expect(parts).toHaveLength(prepared ? (separate ? 4 : 2) : 5);
          applyClassicLook(scene, { reconfigure: fn => fn() });
          const intended = new Map(parts.map(m => [m, true]));
          const world = { staticMeshes: parts, outdoorMeshes: parts, outdoorRevision: 0 };
          const stats = await mergeOutdoorBatchesIncremental(
            scene,
            world,
            new TileBudget(scene, () => Infinity),
            intended,
          );
          expect(stats.kept).toBe(separate ? 3 : 0);
          expect(stats.batches).toBe(separate ? 1 : 2);
          const output = world.outdoorMeshes;
          expect(output.map(m => m.getTotalVertices())).toEqual(
            separate ? [count, count, count, count * 2] : [count * 3, count * 2],
          );
          for (const mesh of output) {
            expect(mesh.isDisposed()).toBe(false);
            expect(intended.get(mesh)).toBe(true);
            expect(mesh.getIndices()!.at(-1)).toBe(mesh.getTotalVertices() - 1);
          }
        } finally {
          scene.dispose();
          engine.dispose();
        }
      }
    });
  }
}
