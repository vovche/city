import { test, expect, describe } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import { Scene } from '@babylonjs/core/scene';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import '../../src/render/babylon-side-effects';
import { isBinaryTile, readBinaryTile } from '../../src/render/tile-binary';
import { makeTilePacket } from '../../src/render/tile-pack';
import { importBinaryTile } from '../../src/render/tile-render';
import { atlasName, triangle, tilePacket, glbOf } from './tile-binary-fixture';

const source = {
  url: '/okhtyrka/okhtyrka-5_5.glb?v=city',
  resolve: async () => {
    throw Error('unplanned download');
  },
};
const makeScene = (engine: NullEngine) => {
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  return scene;
};
const appearance = (m: PBRMaterial) => [
  m.name,
  m.enableSpecularAntiAliasing,
  m.useRadianceOverAlpha,
  m.useSpecularOverAlpha,
  m.albedoColor.asArray(),
  m.alpha,
  m.metallic,
  m.roughness,
  m.metallicF0Factor,
  m.metallicReflectanceColor.asArray(),
  m.emissiveColor.asArray(),
  m.emissiveIntensity,
  m.clearCoat.isEnabled,
  m.clearCoat.intensity,
  m.clearCoat.roughness,
  m.transparencyMode,
  m.alphaCutOff,
  m.useAlphaFromAlbedoTexture,
  m.backFaceCulling,
  m.twoSidedLighting,
];
test('a custom GLB can require an extension outside the city set and keep its extras', async () => {
  const engine = new NullEngine();
  const scene = makeScene(engine);
  try {
    const { json, bin } = triangle();
    json.extensionsUsed = json.extensionsRequired = ['KHR_materials_unlit'];
    json.materials![0]!.extensions = { KHR_materials_unlit: {} };
    json.nodes![0]!.extras = { panel: 'sign' };
    const result = await ImportMeshAsync(new Uint8Array(glbOf(json, bin)), scene, {
      pluginExtension: '.glb',
    });
    const mesh = result.meshes.find(m => m.name === 'wall-a')!;
    expect((mesh.material as PBRMaterial).unlit).toBe(true);
    expect(mesh.metadata.gltf.extras).toEqual({ panel: 'sign' });
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

describe('static city packet', () => {
  test('the GLB and binary versions have the same PBR surface before the classic conversion', async () => {
    const engine = new NullEngine();
    const ref = makeScene(engine),
      scene = makeScene(engine);
    try {
      const { json, bin } = triangle();
      const glb = await ImportMeshAsync(new Uint8Array(glbOf(json, bin)), ref, {
        pluginExtension: '.glb',
        pluginOptions: { gltf: { useSRGBBuffers: false } },
      });
      const result = await importBinaryTile(scene, tilePacket(), source);
      expect(result.meshes.map(m => m.name)).toEqual(glb.meshes.map(m => m.name));
      expect(appearance(result.materials[0]!)).toEqual(
        appearance(glb.meshes[1]!.material as PBRMaterial),
      );
    } finally {
      ref.dispose();
      scene.dispose();
      engine.dispose();
    }
  });
  test('two nodes keep a single material and all VertexBuffers view the transferred packet', async () => {
    const engine = new NullEngine(),
      scene = makeScene(engine);
    try {
      const buffer = tilePacket();
      const result = await importBinaryTile(scene, buffer, source);
      expect(result.materials).toHaveLength(1);
      expect(result.meshes[1]!.material === result.meshes[2]!.material).toBe(true);
      for (const mesh of result.meshes.slice(1)) {
        for (const k of ['position', 'normal', 'uv']) {
          expect((mesh.getVertexBuffer(k)!.getData() as Float32Array).buffer).toBe(buffer);
        }
        expect((mesh.getIndices() as Uint16Array).buffer).toBe(buffer);
      }
      expect(result.roots.length).toBe(1);
      expect(result.meshes[2]!.position.asArray()).toEqual([3, 0, -1]);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
  test('an atlas evicted while the rest of the tile is pending cannot be bound after disposal', async () => {
    const engine = new NullEngine(),
      scene = makeScene(engine);
    try {
      const texture = () =>
        RawTexture.CreateRGBATexture(new Uint8Array(4), 1, 1, scene, false, false);
      let current = texture();
      const old = current;
      const task = importBinaryTile(scene, tilePacket(true), {
        ...source,
        shared: (uri, u, v, mask) => {
          expect(uri).toBe(atlasName);
          expect(mask).toBe(true);
          return current;
        },
      });
      old.dispose();
      current = texture();
      const result = await task;
      expect(result.materials[0]!.albedoTexture === current).toBe(true);
      expect(result.materials[0]!.albedoTexture?.getInternalTexture()).not.toBeNull();
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
  test('finalization failure rolls back bound geometry and owned uploads, preserving live loans', async () => {
    const engine = new NullEngine(),
      scene = makeScene(engine);
    try {
      const atlas = RawTexture.CreateRGBATexture(new Uint8Array(4), 1, 1, scene, false, false);
      const borrow = { ...source, shared: () => atlas };
      const resident = await importBinaryTile(scene, tilePacket(true), borrow);
      const resources = () =>
        [...scene.meshes, ...scene.geometries, ...scene.materials, ...scene.textures]
          .map(resource => resource.uniqueId)
          .sort();
      const before = resources();
      const observers = scene.onDisposeObservable.observers.length;
      for (const attempt of [
        borrow,
        { ...source, resolve: async () => 'data:image/webp;base64,AA==' },
      ]) {
        await expect(
          importBinaryTile(scene, tilePacket(true), {
            ...attempt,
            finalize(materials) {
              expect(materials).toHaveLength(1);
              const bound = scene.meshes.filter(mesh => mesh.material === materials[0]);
              expect(bound.map(mesh => mesh.getTotalVertices())).toEqual([3, 3]);
              expect(materials[0]!.albedoTexture === atlas).toBe(attempt === borrow);
              throw Error('finalization failed');
            },
          }),
        ).rejects.toThrow('finalization failed');
        expect(resources()).toEqual(before);
        expect(scene.onDisposeObservable.observers).toHaveLength(observers);
        expect(resident.materials[0]!.albedoTexture === atlas).toBe(true);
        expect(atlas.getInternalTexture()).not.toBeNull();
      }
      const retry = await importBinaryTile(scene, tilePacket(true), borrow);
      expect(retry.materials[0]!.albedoTexture === atlas).toBe(true);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
  test('a synchronous upload error releases the wrapper and scene observer', async () => {
    const engine = new NullEngine(),
      scene = makeScene(engine);
    try {
      const observers = scene.onDisposeObservable.observers.length;
      engine.createTexture = () => {
        throw Error('upload failed');
      };
      await expect(
        importBinaryTile(scene, tilePacket(true), {
          ...source,
          resolve: async () => 'data:image/webp;base64,AA==',
        }),
      ).rejects.toThrow('upload failed');
      expect(scene.textures).toHaveLength(0);
      expect(scene.onDisposeObservable.observers).toHaveLength(observers);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
  test('scene disposal rejects an upload even when the engine never calls back', async () => {
    const engine = new NullEngine(),
      scene = makeScene(engine);
    try {
      const create = engine.createTexture.bind(engine);
      engine.createTexture = (...args) => {
        args[5] = null;
        queueMicrotask(() => scene.dispose());
        return create(...args);
      };
      const task = importBinaryTile(scene, tilePacket(true), {
        ...source,
        resolve: async () => 'data:image/webp;base64,AA==',
      });
      await expect(Promise.race([task, Bun.sleep(500).then(() => 'hung')])).rejects.toThrow(
        'Scene disposed',
      );
      expect(scene.isDisposed).toBe(true);
    } finally {
      engine.dispose();
    }
  });
  test('failed image loading leaves no meshes, materials or dangling texture wrappers', async () => {
    const engine = new NullEngine(),
      scene = makeScene(engine);
    try {
      await expect(importBinaryTile(scene, tilePacket(true), source)).rejects.toThrow(
        'unplanned download',
      );
      expect([scene.meshes.length, scene.materials.length, scene.textures.length]).toEqual([
        0, 0, 0,
      ]);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
  test('unsupported documents stay GLB, including unrepresentable names', () => {
    for (const change of ['animation', 'name', 'rotation', 'unknown']) {
      const { json, bin } = triangle();
      if (change === 'animation') json.animations = [{ channels: [], samplers: [] }];
      if (change === 'name') json.nodes![0]!.name = 'a'.repeat(1025);
      if (change === 'rotation') json.nodes![0]!.rotation = [0, 0, 0, 1];
      if (change === 'unknown') json.extensionsRequired = ['EXT_future_shader'];
      expect(makeTilePacket(json, bin.length)).toBeNull();
    }
  });
  test('invalid counts, offsets, indices and non-finite geometry are rejected before import', () => {
    const buffer = tilePacket();
    expect(isBinaryTile(buffer)).toBe(true);
    expect(() => readBinaryTile(buffer.slice(0, -4))).toThrow();
    for (const at of [2, 3, 4, 8, 11]) {
      const copy = buffer.slice(0);
      new Uint32Array(copy)[at] = 0xffffffff;
      expect(() => readBinaryTile(copy)).toThrow();
    }
    const parts = readBinaryTile(buffer);
    parts[0]!.indices[2] = 9;
    expect(() => readBinaryTile(buffer)).toThrow();
    parts[0]!.indices[2] = 2;
    parts[0]!.positions[0] = NaN;
    expect(() => readBinaryTile(buffer)).toThrow();
  });
});
