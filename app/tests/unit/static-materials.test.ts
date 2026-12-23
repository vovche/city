import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TileBudget } from '../../src/render/tile-budget';
import { describe, expect, test } from 'bun:test';
import { Skeleton } from '@babylonjs/core/Bones/skeleton';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Material } from '@babylonjs/core/Materials/material';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { WorldJson } from '../../src/app/world-json';
import { buildNewMaterials } from '../../src/render/new-materials';
import { applyClassicLook } from '../../src/render/classic-look';
import { loadWorld } from '../../src/render/world';
import { warmupMaterials } from '../../src/render/warmup';

const json = {
  source: { exporter: 'osm-okhtyrka@0.1' },
  spawn: { x: 0, z: 0 },

  render: {},
} as unknown as WorldJson;
const city = { json, reconfigure: (change: () => void) => change() };

function fixture() {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  function tile(name = 'house_facade_tex', prefix = 'static/okhtyrka/') {
    const mesh = MeshBuilder.CreateBox(prefix + name, {}, scene);
    const material = new PBRMaterial(name, scene);
    material.albedoColor = new Color3(0.3, 0.4, 0.5);
    mesh.material = material;
    return { mesh, material };
  }
  const texture = () =>
    RawTexture.CreateRGBATexture(new Uint8Array([255, 255, 255, 255]), 1, 1, scene, false, false);
  return {
    scene,
    tile,
    texture,
    dispose() {
      scene.dispose();
      engine.dispose();
    },
  };
}

describe('material lifetimes on static city geometry', () => {
  test('streamed binds share preparation time and drain across renders without rebinding', async () => {
    const { scene, tile, dispose } = fixture();
    try {
      const camera = new FreeCamera('camera', Vector3.Zero(), scene);
      camera.layerMask = 0; // Drive bind events explicitly, but use real render boundaries.
      const chunks = ['b', 'c'].map(id => ({
        id,
        glbUrl: '/' + id + '.glb',
        centre: [1, 0] as [number, number],
      }));
      const world = await loadWorld(
        scene,
        { glbUrl: '/first.glb', json, hash: null, chunks },
        () => {},
        () => {},
        {
          decodeTile: null,
          importMeshes: (async (url: string) => ({
            meshes: Array.from({ length: 4 }, (_, i) => tile(url + i).mesh),
          })) as never,
        },
      );
      let time = 0,
        allowance = 2;
      const budget = () =>
        new TileBudget(scene, () => allowance, {
          now: () => time,
          nextFrame: async () => {
            throw Error('unexpected wait');
          },
        });
      const calls: string[] = [];
      for (const { id } of chunks) {
        expect(
          await world.loadCityChunk!(id, 'near', {
            budget: budget(),
            isCurrent: () => true,
            prepare: async () => () => {},
          }),
        ).toBe(true);
        for (const [i, mesh] of world.chunkMeshes.get(id)!.entries()) {
          const material = mesh.material!;
          const freeze = material.freeze.bind(material);
          material.freeze = () => {
            calls.push(id + i);
            time += i >= 2 ? 2 : 1;
            freeze();
          };
        }
      }
      scene.render();
      expect(calls).toEqual([]);
      const baseline = scene.onAfterRenderObservable.observers.length;
      const preparation = budget();
      scene.onBeforeRenderObservable.addOnce(() => {
        preparation.charge(null, () => {
          time++;
        });
        for (const i of [0, 1, 2, 3])
          for (const { id } of chunks) {
            const mesh = world.chunkMeshes.get(id)![i]!;
            mesh.material!.onBindObservable.notifyObservers(mesh);
            mesh.material!.onBindObservable.notifyObservers(mesh);
          }
      });
      scene.render();
      expect(calls).toEqual(['b0']);
      expect(world.unloadChunk('b')).toBe(true);
      const frames: string[][] = [];
      let after = 0;
      const overlap = new TileBudget(scene, () => allowance, {
        now: () => time,
        nextFrame: async () => {
          if (frames.length === 1) {
            allowance = 4;
            scene.onAfterRenderObservable.addOnce(() => after++);
          }
          if (frames.length >= 3) throw Error('preparation stalled');
          scene.render();
          frames.push([...calls]);
        },
      });
      // Two full renders must pass before preparation can resume on the third.
      await overlap.checkpoint();
      expect(after).toBe(1);
      expect(frames).toEqual([
        ['b0', 'c0', 'c1'],
        ['b0', 'c0', 'c1', 'c2', 'c3'],
        ['b0', 'c0', 'c1', 'c2', 'c3'],
      ]);
      // Babylon defers observer removal until the notification has finished.
      await Bun.sleep(1);
      expect(scene.onAfterRenderObservable.observers.length).toBe(baseline);
    } finally {
      dispose();
    }
  });

  test('one atlas material serves two adjacent chunks and is released only after the last unload', async () => {
    const { scene, tile, texture, dispose } = fixture();
    try {
      let image = texture();
      const originals: PBRMaterial[] = [];
      const world = await loadWorld(
        scene,
        {
          glbUrl: '/t/first.glb',
          json,
          hash: null,
          spawnChunkId: 'a',
          chunks: [
            { id: 'a', glbUrl: '/t/first.glb', centre: [0, 0] },
            { id: 'b', glbUrl: '/t/b.glb', centre: [100, 0] },
          ],
        },
        () => {},
        () => {},
        {
          decodeTile: null,
          importMeshes: (async () => {
            const { mesh, material } = tile();
            originals.push(material);
            material.albedoTexture = image;
            return { meshes: [mesh] };
          }) as never,
        },
      );
      applyClassicLook(scene, world);
      const first = world.chunkMeshes.get('a')![0]!.material as StandardMaterial;
      expect(first).toBeInstanceOf(StandardMaterial);
      world.registerChunkMeshes('a', world.chunkMeshes.get('a')!);
      expect(originals[0]!.isFrozen).toBe(false);
      const frame = () => scene.onAfterRenderObservable.notifyObservers(scene);
      frame();
      frame();
      expect(first.isFrozen).toBe(false);
      first.onBindObservable.notifyObservers(world.chunkMeshes.get('a')![0]!);
      frame();
      expect(first.isFrozen).toBe(true);
      let freezes = 0;
      const freeze = first.freeze.bind(first);
      first.freeze = () => {
        freezes++;
        freeze();
      };
      const unrelated = tile('outside');
      const second = (await world.loadChunk('b'))!;
      applyClassicLook(scene, world, second);
      world.registerChunkMeshes('b', second.meshes);
      expect(unrelated.mesh.material === unrelated.material).toBe(true);
      expect(originals[1]!.isFrozen).toBe(false);
      expect(scene.materials.includes(originals[1]!)).toBe(false);
      first.onBindObservable.notifyObservers(second.meshes[0]!);
      frame();
      frame();
      expect(freezes).toBe(0);
      expect(second?.meshes[0]?.material === first).toBe(true);
      expect(world.unloadChunk('a')).toBe(true);
      expect(scene.materials.includes(first)).toBe(true);
      expect(scene.textures.includes(image)).toBe(true);
      const again = (await world.loadChunk('a'))!;
      applyClassicLook(scene, world, again);
      world.registerChunkMeshes('a', again.meshes);
      expect(again.meshes[0]!.material === first).toBe(true);
      expect(world.unloadChunk('b')).toBe(true);
      expect(scene.textures.includes(image)).toBe(true);
      world.reconfigure(() => {
        expect(first.isFrozen).toBe(false);
      });
      first.onBindObservable.notifyObservers(again.meshes[0]!);
      frame();
      expect(freezes).toBe(1);
      expect(world.unloadChunk('a')).toBe(true);
      expect(scene.materials.includes(first)).toBe(false);
      expect(scene.textures.includes(image)).toBe(false);
      image = texture();
      const next = await world.loadChunk('a');
      applyClassicLook(scene, world);
      expect(next?.meshes[0]?.material === first).toBe(false);
    } finally {
      dispose();
    }
  });

  test('a discarded variant cannot freeze after replacement, and only static finals freeze', async () => {
    const { scene, tile, texture, dispose } = fixture();
    try {
      const world = await loadWorld(
        scene,
        {
          glbUrl: '/first.glb',
          json,
          hash: null,
          chunks: [
            { id: 'b', glbUrl: '/okhtyrka/b.glb', farUrl: '/okhtyrka/b-far.glb', centre: [1, 0] },
          ],
        },
        () => {},
        () => {},
        {
          decodeTile: null,
          importMeshes: (async (url: string) => {
            if (url === '/first.glb') return { meshes: [tile('spawn').mesh] };
            const road = tile('road_marking'),
              tree = tile('tree'),
              actor = tile('actor'),
              glass = tile('glass');
            road.material.transparencyMode = Material.MATERIAL_ALPHATEST;
            road.material.alphaCutOff = 0.37;
            glass.material.albedoTexture = texture();
            glass.material.transparencyMode = Material.MATERIAL_ALPHABLEND;
            tree.material.metadata = { volumetricTree: true };
            actor.mesh.skeleton = new Skeleton('actor', 'actor', scene);
            return { meshes: [road.mesh, tree.mesh, actor.mesh, glass.mesh] };
          }) as never,
        },
      );
      applyClassicLook(scene, world);
      const load = async (variant: 'near' | 'far') => {
        const added = (await world.loadChunk('b', variant))!;
        applyClassicLook(scene, world, added);
        world.registerChunkMeshes('b', added.meshes);
        for (const mesh of added.meshes) mesh.material!.onBindObservable.notifyObservers(mesh);
        return added.meshes.map(mesh => mesh.material!);
      };
      const stale = (await load('far'))[0]!;
      const finals = await load('near');
      scene.onAfterRenderObservable.notifyObservers(scene);
      scene.onAfterRenderObservable.notifyObservers(scene);
      expect(stale.isFrozen).toBe(false);
      expect(scene.materials.includes(stale)).toBe(false);
      const road = finals[0] as StandardMaterial;
      expect(road.zOffset).toBe(-6);
      expect(road.zOffsetUnits).toBe(-24);
      expect(road.alphaCutOff).toBe(0.37);
      expect(road.transparencyMode).toBe(Material.MATERIAL_ALPHATEST);
      expect(road.isFrozen).toBe(true);
      expect(finals[1]).toBeInstanceOf(PBRMaterial);
      expect(finals[2]).toBeInstanceOf(PBRMaterial);
      expect(finals[2]!.isFrozen).toBe(false);
      expect((finals[3] as StandardMaterial).useAlphaFromDiffuseTexture).toBe(true);
      expect(world.unloadChunk('b')).toBe(true);
    } finally {
      dispose();
    }
  });

  test('a changed shader input, mutable object or different facade family stays independent', () => {
    const { scene, tile, texture, dispose } = fixture();
    try {
      const base = tile(),
        same = tile(),
        image = texture();
      base.material.albedoTexture = same.material.albedoTexture = image;
      const changes = [
        (m: PBRMaterial) => {
          m.albedoColor.r += 0.01;
        },
        (m: PBRMaterial) => {
          m.albedoTexture = texture();
        },
        (m: PBRMaterial) => {
          m.emissiveColor.r = 0.2;
        },
        (m: PBRMaterial) => {
          m.zOffset = -2;
        },
        (m: PBRMaterial) => {
          m.zOffsetUnits = -4;
        },
        (m: PBRMaterial) => {
          m.alpha = 0.3;
        },
        (m: PBRMaterial) => {
          m.twoSidedLighting = true;
        },
        (m: PBRMaterial) => {
          m.bumpTexture = texture();
        },
        (m: PBRMaterial) => {
          m.backFaceCulling = false;
        },
        (m: PBRMaterial) => {
          m.transparencyMode = Material.MATERIAL_ALPHATEST;
        },
        (m: PBRMaterial) => {
          m.emissiveTexture = texture();
        },
      ];
      const different = changes.map(change => {
        const t = tile();
        t.material.albedoTexture = image;
        change(t.material);
        return t.mesh;
      });
      const mutable = tile('house_facade_tex', 'hero/'),
        kit = tile('kit_atlas');
      mutable.material.albedoTexture = kit.material.albedoTexture = image;
      applyClassicLook(scene, city);
      expect(same.mesh.material === base.mesh.material).toBe(true);
      for (const mesh of [...different, mutable.mesh, kit.mesh])
        expect(mesh.material === base.mesh.material).toBe(false);
      const off = tile('roof_flat'),
        copy = tile('roof_flat');
      applyClassicLook(scene, { reconfigure: city.reconfigure });
      expect(off.mesh.material === copy.mesh.material).toBe(false);
    } finally {
      dispose();
    }
  });

  test('disposed solid materials are evicted and an existing dirty block survives conversion', () => {
    const { scene, tile, dispose } = fixture();
    try {
      scene.blockMaterialDirtyMechanism = true;
      const a = tile('roof_flat'),
        b = tile('roof_flat');
      applyClassicLook(scene, city);
      expect(scene.blockMaterialDirtyMechanism).toBe(true);
      expect(a.mesh.material === b.mesh.material).toBe(true);
      const old = a.mesh.material!;
      old.dispose(false, false);
      scene.blockMaterialDirtyMechanism = false;
      const c = tile('roof_flat');
      applyClassicLook(scene, city);
      expect(c.mesh.material === old).toBe(false);
      expect(scene.blockMaterialDirtyMechanism).toBe(false);
    } finally {
      dispose();
    }
  });

  test('a failed construction restores both unblocked and nested scenes', () => {
    const { scene, dispose } = fixture();
    try {
      for (const outer of [false, true]) {
        scene.blockMaterialDirtyMechanism = outer;
        expect(() =>
          buildNewMaterials(scene, () => {
            expect(scene.blockMaterialDirtyMechanism).toBe(true);
            throw new Error('failed material');
          }),
        ).toThrow('failed material');
        expect(scene.blockMaterialDirtyMechanism).toBe(outer);
      }
    } finally {
      dispose();
    }
  });

  test('shader warmup covers a facade with and without UV and normals', async () => {
    const { scene, tile, dispose } = fixture();
    try {
      const a = tile(),
        b = tile(),
        c = tile(),
        d = tile();
      b.mesh.removeVerticesData('uv');
      c.mesh.removeVerticesData('normal');
      const standard = new StandardMaterial('atlas', scene);
      for (const obj of [a, b, c, d]) obj.mesh.material = standard;
      const calls: string[] = [];
      standard.forceCompilationAsync = async m => {
        calls.push(m.name);
      };
      expect(await warmupMaterials(scene)).toBe(3);
      expect(calls.length).toBe(3);
    } finally {
      dispose();
    }
  });
});
