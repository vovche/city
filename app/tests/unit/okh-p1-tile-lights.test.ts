import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { Scene } from '@babylonjs/core/scene';
import '../../src/render/babylon-side-effects';
import {
  mergeOutdoorBatches,
  mergeOutdoorBatchesIncremental,
} from '../../src/render/outdoor-batches';
import { TileBudget } from '../../src/render/tile-budget';
import { importChunk } from '../../src/render/world-import';

// A JSON-only GLB with zero-initialized positions.
function tile() {
  const json = JSON.stringify({
    asset: { version: '2.0' },
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
    accessors: [{ componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [0, 0, 0] }],
    materials: [{ name: 'road_minor' }],
  });
  const bytes = new TextEncoder().encode(json.padEnd(Math.ceil(json.length / 4) * 4));
  const glb = new Uint8Array(20 + bytes.length);
  new Uint32Array(glb.buffer, 0, 5).set([0x46546c67, 2, glb.length, bytes.length, 0x4e4f534a]);
  glb.set(bytes, 20);
  return glb;
}

const preview = '/__bell-dev/bake/12345678-1234-4234-8234-123456789abc/okhtyrka';

for (const [url, lights, early, final, addDuringLoad] of [
  ['/okhtyrka/okhtyrka-1_2.glb', 5, 5, 5, false],
  ['/okhtyrka/region-1_2-far.glb?v=1', 6, 6, 7, true],
  ['/okhtyrka/okhtyrka-2_1.glb', 2, 4, 4, false],
  [`${preview}/okhtyrka-1_2.glb?v=2`, 5, 5, 5, false],
  [`${preview}/region-1_2-far.glb?v=3`, 5, 5, 5, false],
  [`${preview}/model.glb`, 5, 4, 5, false],
  [`/other${preview}/region-1_2-far.glb`, 5, 4, 5, false],
  ['/okhtyrka/model.glb', 5, 4, 5, false],
] as const) {
  test(`GLB light capacity at material creation and completion for ${url}`, async () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const addLight = () => new PointLight('light', Vector3.Zero(), scene);
      for (let i = 0; i < lights; i++) addLight();
      const observed: number[] = [];
      const chunk = await importChunk(scene, url, null, () => {}, {
        decodeTile: null,
        importMeshes: (_, target, options) => {
          const gltf = options!.pluginOptions!.gltf!;
          const initialize = gltf.onMaterialLoaded;
          gltf.onMaterialLoaded = material => {
            initialize?.(material);
            if (material instanceof PBRMaterial) observed.push(material.maxSimultaneousLights);
            if (addDuringLoad) addLight();
          };
          return ImportMeshAsync(tile(), target, options);
        },
      });
      expect(observed).toEqual([early]);
      expect(chunk.materials).toHaveLength(1);
      expect((chunk.materials[0] as PBRMaterial).maxSimultaneousLights).toBe(final);
    } finally {
      engine.dispose();
    }
  });
}

test('preview tiles keep GLB decoding in right-handed binary mode', async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const originalFetch = globalThis.fetch;
  const flags: (boolean | undefined)[] = [];
  try {
    globalThis.fetch = Object.assign(async () => new Response(tile()), originalFetch);
    await importChunk(scene, `${preview}/region-1_2-far.glb?v=3`, null, () => {}, {
      binaryTiles: true,
      decodeTile: async (buffer, binary) => {
        flags.push(binary);
        return buffer;
      },
    });
    expect(flags).toEqual([false]);
  } finally {
    globalThis.fetch = originalFetch;
    engine.dispose();
  }
});

test('tile initialization skips borrowed and non-PBR materials and preserves higher limits', async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const borrowed = new PBRMaterial('existing', scene);
    for (let i = 0; i < 5; i++) new PointLight('light', Vector3.Zero(), scene);
    await importChunk(scene, '/okhtyrka/region-0_1.glb', null, () => {}, {
      decodeTile: null,
      importMeshes: (_, target, options) => {
        const initialize = options!.pluginOptions!.gltf!.onMaterialLoaded!;
        const standard = new StandardMaterial('standard', scene);
        const higher = new PBRMaterial('higher', scene);
        higher.maxSimultaneousLights = 8;
        for (const material of [borrowed, standard, higher]) initialize(material);
        // Babylon itself can still raise these at completion.
        expect([borrowed, standard, higher].map(m => m.maxSimultaneousLights)).toEqual([4, 4, 8]);
        return ImportMeshAsync(tile(), target, options);
      },
    });
  } finally {
    engine.dispose();
  }
});

for (const [path, variant, lights, expected] of [
  ['hidden', 'tint', 5, 5],
  ['hidden', 'tint', 2, 4],
  ['hidden', 'diffuse', 5, 4],
  ['hidden', 'normal', 5, 4],
  ['hidden', 'culled', 5, 4],
  ['hidden', 'one-sided', 5, 4],
  ['hidden', 'single', 5, 5],
  ['hidden', 'single', 2, 4],
  ['hidden', 'single diffuse', 5, 4],
  ['hidden', 'single normal', 5, 4],
  ['city', 'single', 5, 5],
  ['city', 'single', 2, 4],
  ['city', 'tint', 5, 4],
  ['plain', 'single', 5, 4],
  ['plain', 'tint', 5, 4],
  ['mixed', 'single', 5, 4],
  ['hidden', 'single facade', 5, 5],
  ['city', 'single facade', 5, 5],
  ['hidden', 'single facade', 2, 4],
  ['city', 'single facade', 2, 4],
  ['city', 'single diffuse', 5, 4],
  ['plain', 'single facade', 5, 4],
  ['mixed', 'single facade', 5, 4],
  ['hidden', 'single facade normal', 5, 4],
  ['city', 'single facade normal', 5, 4],
  ['hidden', 'facade', 5, 4],
  ['city', 'facade', 5, 4],
  ['hidden', 'single zone', 5, 5],
  ['city', 'single zone', 5, 5],
  ['hidden', 'single zone', 2, 4],
  ['city', 'single zone', 2, 4],
  ['plain', 'single zone', 5, 4],
  ['mixed', 'single zone', 5, 4],
  ['hidden', 'single zone normal', 5, 4],
  ['city', 'zone', 5, 4],
] as const) {
  test(`outdoor batch light capacity for ${path} ${variant} with ${lights} lights`, async () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      for (let i = 0; i < lights; i++) new PointLight('light', Vector3.Zero(), scene);
      const facade = variant.includes('facade');
      const zone = variant.includes('zone');
      const source = new StandardMaterial(
        zone ? 'ground_sand' : facade ? 'brick_white_tex' : 'source',
        scene,
      );
      const sync = path !== 'hidden';
      const single = variant.startsWith('single');
      source.backFaceCulling = single || variant === 'culled';
      source.twoSidedLighting = !single && variant !== 'one-sided';
      if (zone || facade || variant.endsWith('diffuse'))
        source.diffuseTexture = new Texture(null, scene);
      if (variant.endsWith('normal')) source.bumpTexture = new Texture(null, scene);
      const meshes = ['a', 'b'].map(name => {
        const city = path === 'city' || (path === 'mixed' && name === 'a');
        const prefix = city ? 'static/okhtyrka/' : sync ? 'static/plain/' : '';
        const mesh = CreateBox(prefix + name, {}, scene);
        mesh.material = source;
        mesh.isVisible = sync;
        return mesh;
      });
      const world = { staticMeshes: meshes, outdoorMeshes: meshes, outdoorRevision: 0 };
      const stats = sync
        ? mergeOutdoorBatches(scene, world)
        : await mergeOutdoorBatchesIncremental(
            scene,
            world,
            new TileBudget(scene),
            new Map(meshes.map(mesh => [mesh, true])),
          );
      expect(stats.batches).toBe(1);
      const batch = world.outdoorMeshes[0]!;
      expect(batch.isVisible).toBe(sync);
      expect(batch.isVerticesDataPresent('color')).toBe(true);
      const material = batch.material as StandardMaterial;
      expect(material.backFaceCulling).toBe(source.backFaceCulling);
      expect(material.twoSidedLighting).toBe(source.twoSidedLighting);
      expect(material.diffuseTexture).toBe(source.diffuseTexture);
      expect(material.maxSimultaneousLights).toBe(expected);
      expect(source.maxSimultaneousLights).toBe(4);
    } finally {
      engine.dispose();
    }
  });
}

test('streamed textured batches save scene mesh passes beyond skipping freeze', async () => {
  async function merge(hidden: boolean) {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      CreateBox('unrelated', {}, scene);
      const source = new StandardMaterial('source', scene);
      const diffuse = new Texture(null, scene);
      const bump = new Texture(null, scene);
      source.diffuseTexture = diffuse;
      source.bumpTexture = bump;
      source.backFaceCulling = false;
      source.twoSidedLighting = true;
      source.useAlphaFromDiffuseTexture = true;
      source.alphaCutOff = 0.4;
      source.zOffset = -2;
      source.zOffsetUnits = -1;
      const meshes = ['a', 'b'].map(name => {
        const mesh = CreateBox(name, {}, scene);
        mesh.material = source;
        mesh.isVisible = !hidden;
        return mesh;
      });
      const world = { staticMeshes: meshes, outdoorMeshes: meshes, outdoorRevision: 0 };
      let passes = 0;
      const iterator = scene.meshes[Symbol.iterator];
      Object.defineProperty(scene.meshes, Symbol.iterator, {
        configurable: true,
        get() {
          passes++;
          return iterator;
        },
      });
      if (hidden) {
        await mergeOutdoorBatchesIncremental(
          scene,
          world,
          new TileBudget(scene),
          new Map(meshes.map(mesh => [mesh, true])),
        );
      } else {
        mergeOutdoorBatches(scene, world);
      }
      Reflect.deleteProperty(scene.meshes, Symbol.iterator);
      expect(world.outdoorMeshes).toHaveLength(1);
      const material = world.outdoorMeshes[0]!.material as StandardMaterial;
      expect(material).not.toBe(source);
      expect(material.isFrozen).toBe(!hidden);
      expect(scene.blockMaterialDirtyMechanism).toBe(false);
      for (const surface of [source, material]) {
        expect(surface.blockDirtyMechanism).toBe(false);
        expect(surface.diffuseTexture).toBe(diffuse);
        expect(surface.bumpTexture).toBe(bump);
        expect(surface.backFaceCulling).toBe(false);
        expect(surface.twoSidedLighting).toBe(true);
        expect(surface.useAlphaFromDiffuseTexture).toBe(true);
        expect(surface.alphaCutOff).toBe(0.4);
        expect(surface.zOffset).toBe(-2);
        expect(surface.zOffsetUnits).toBe(-1);
      }
      return passes;
    } finally {
      engine.dispose();
    }
  }

  const synchronous = await merge(false);
  const streamed = await merge(true);
  expect(streamed).toBeLessThan(synchronous - 1);
});
