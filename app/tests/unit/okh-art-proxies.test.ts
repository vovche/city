import { expect, test } from 'bun:test';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Ray } from '@babylonjs/core/Culling/ray';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { AssetContainer } from '@babylonjs/core/assetContainer';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { Scene } from '@babylonjs/core/scene';
import { setHiddenBuildingMask } from '../../src/render/building-mask';
import { layerBit } from '../../src/render/layers';
import { createCityModels } from '../../src/render/okh-art/models';
import { STANDIN_PREFIX, type StandinPart } from '../../src/render/okh-art/site-proxies';
import type { CityArt } from '../../src/render/okh-art/textures';
import type { LoadedWorld } from '../../src/render/world';

const SCALE = 0.875;

/** A box stored like a meshopt-quantized tile node: int16 positions, int8 normals. */
function part(scene: Scene, name: string, x: number, material: StandardMaterial) {
  const box = CreateBox('source', { size: 2 }, scene);
  const mesh = new Mesh(name, scene);
  const positions = Int16Array.from({ length: 24 * 4 }, (_, i) =>
    i % 4 === 3 ? 0 : box.getVerticesData('position')![((i / 4) | 0) * 3 + (i % 4)]! * 32767,
  );
  const normals = Int8Array.from({ length: 24 * 4 }, (_, i) =>
    i % 4 === 3 ? 0 : box.getVerticesData('normal')![((i / 4) | 0) * 3 + (i % 4)]! * 127,
  );
  const engine = scene.getEngine();
  for (const [kind, data, type, stride] of [
    ['position', positions, VertexBuffer.SHORT, 8],
    ['normal', normals, VertexBuffer.BYTE, 4],
  ] as const)
    mesh.setVerticesBuffer(
      new VertexBuffer(engine, data, kind, {
        type,
        normalized: true,
        stride,
        size: 3,
        useBytes: true,
        takeBufferOwnership: true,
      }),
      true,
      24,
    );
  mesh.setIndices(box.getIndices()!, 24);
  box.dispose();
  mesh.scaling.setAll(SCALE);
  mesh.position.set(x, 1, -20);
  mesh.material = material;
  mesh.computeWorldMatrix(true);
  return mesh;
}

const marker = (x: number) => `static/okhtyrka/nb3/house/${x * 100}/0/-2000/0`;

function fixture() {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const camera = new FreeCamera('camera', new Vector3(0, 2, 0), scene);
  camera.setTarget(new Vector3(0, 2, -20));
  const roof = new StandardMaterial('roof_ridge', scene);
  const facade = new StandardMaterial('house_facade_tex', scene);
  // Far beyond the last hero LOD: these sites keep their originals.
  const xs = [500, 700, 720];
  const roofs = xs.map(x => part(scene, marker(x), x, roof));
  const walls = xs.map(x => part(scene, marker(x) + '.001', x, facade));
  const world = {
    staticMeshes: [...roofs, ...walls],
    chunkMeshes: new Map([['1_1', [...roofs, ...walls]]]),
    meshRevision: 0,
    outdoorRevision: 0,
  } as unknown as LoadedWorld;
  const lod = { url: 'data/test.glb', materials: {}, lights: { night: 'lamp' } };
  const bindings: ((t: Texture) => void)[] = [];
  const art = {
    quality: 'low',
    catalog: { objects: { house: { lods: [lod, lod, lod] } } },
    watch(_: string, apply: (t: Texture) => void) {
      bindings.push(apply);
      return () => {};
    },
  } as unknown as CityArt;
  const models = createCityModels(
    scene,
    art,
    () => world,
    'night',
    async () => {
      const group = new AssetContainer(scene);
      const source = CreateBox('brick', {}, scene);
      source.setVerticesData('uv2', source.getVerticesData('uv')!);
      source.material = new PBRMaterial('brick', scene);
      group.meshes.push(source);
      group.materials.push(source.material);
      group.removeAllFromScene();
      return group;
    },
  );
  const tick = () => scene.onBeforeRenderObservable.notifyObservers(scene);
  /** The throttle is wall-clock: let it expire. */
  async function later() {
    await Bun.sleep(130);
    tick();
  }
  const standins = () => scene.meshes.filter(m => m.name.startsWith(STANDIN_PREFIX)) as Mesh[];
  const ranges = (mesh: Mesh) => mesh.metadata.okhStandin.parts as StandinPart[];
  async function start() {
    tick();
    await later();
  }
  /** Every part is drawn by exactly one of: itself, a live stand-in range, the hero. */
  function once(replaced: Mesh[] = []) {
    for (const source of world.staticMeshes as Mesh[]) {
      const own = source.isVisible && source.isEnabled() && source.visibility > 0;
      const batched = standins()
        .filter(s => s.isEnabled())
        .flatMap(ranges)
        .filter(r => r.live && r.sourceId === source.uniqueId).length;
      const hidden = !source.isVisible || !source.isEnabled();
      expect(Number(own) + batched + Number(replaced.includes(source))).toBe(
        hidden && !batched ? 0 : 1,
      );
    }
  }
  return {
    engine,
    scene,
    camera,
    world,
    roofs,
    walls,
    art,
    bindings,
    models,
    tick,
    later,
    start,
    standins,
    ranges,
    once,
  };
}

test('one stand-in per compatible group, at the exact world positions of its parts', async () => {
  const f = fixture();
  // Warm the real shader, but force one pending frame even if another test populated the cache.
  const material = f.roofs[0]!.material as StandardMaterial;
  const original = material.isReadyForSubMesh;
  material.isReadyForSubMesh = (...args) => {
    original.apply(material, args);
    return false;
  };
  f.tick();
  expect(f.roofs.map(m => m.visibility)).toEqual([1, 1, 1]);
  f.once();
  material.isReadyForSubMesh = original;
  await f.later();
  const [standin, ...rest] = f.standins();
  expect(rest).toEqual([]);
  expect(standin!.name).toBe(STANDIN_PREFIX + '1_1/roof_ridge');
  expect(standin!.material).toBe(f.roofs[0]!.material);
  expect(standin!.isPickable).toBe(false);
  expect(f.roofs.map(m => m.visibility)).toEqual([0, 0, 0]);
  // The facade shader depends on each mesh's own base height.
  expect(f.walls.map(m => m.visibility)).toEqual([1, 1, 1]);
  const positions = standin!.getVerticesData('position')!;
  const normals = standin!.getVerticesData('normal')!;
  const indices = standin!.getIndices()!;
  const world = standin!.computeWorldMatrix(true);
  f.ranges(standin!).forEach((range, i) => {
    const source = f.roofs[i]!;
    const own = source.getIndices()!;
    expect(range.end - range.start).toBe(own.length);
    for (let k = 0; k < own.length; k++) {
      const v = indices[range.start + k]!;
      expect(v).toBe(range.vertexStart + own[k]!);
      const at = Vector3.TransformCoordinates(Vector3.FromArray(positions, v * 3), world);
      const expected = Vector3.TransformCoordinates(
        Vector3.FromArray(source.getVerticesData('position')!, own[k]! * 3),
        source.getWorldMatrix(),
      );
      expect(Vector3.Distance(at, expected)).toBeLessThan(1e-4);
      expect(normals[v * 3]).toBe(source.getVerticesData('normal')![own[k]! * 3]!);
    }
  });
  f.once();
  // Picks still land on the originals.
  const hit = f.scene.pickWithRay(
    new Ray(new Vector3(500, 10, -20), new Vector3(0, -1, 0)),
    m => m.isPickable && m.isVisible && m.isEnabled(),
  );
  expect([f.roofs[0]!, f.walls[0]!]).toContain(hit!.pickedMesh as Mesh);
  f.engine.dispose();
});

test('culled, disabled and hero-replaced parts collapse their range without a rebuild', async () => {
  const f = fixture();
  await f.start();
  const standin = f.standins()[0]!;
  f.roofs[0]!.isVisible = false;
  f.once();
  await f.later();
  expect(f.ranges(standin).map(r => r.live)).toEqual([false, true, true]);
  const range = f.ranges(standin)[0]!;
  expect(new Set(standin.getIndices()!.slice(range.start, range.end)).size).toBe(1);
  f.once();
  f.roofs[0]!.isVisible = true;
  f.once();
  await f.later();
  expect(f.ranges(standin).map(r => r.live)).toEqual([true, true, true]);

  f.camera.position.set(500, 2, -18);
  f.camera.getViewMatrix(true);
  await f.later();
  await Bun.sleep(1);
  for (const bind of f.bindings) {
    const tex = new Texture(null, f.scene);
    tex.isReady = () => true;
    bind(tex);
  }
  f.tick();
  await f.later();
  expect(f.ranges(standin).map(r => r.live)).toEqual([false, true, true]);
  expect(f.standins()).toEqual([standin]);
  f.once([f.roofs[0]!, f.walls[0]!]);

  f.camera.position.set(0, 2, 0);
  f.camera.getViewMatrix(true);
  await f.later();
  expect(f.ranges(standin).map(r => r.live)).toEqual([true, true, true]);
  f.once();

  f.roofs[1]!.setEnabled(false);
  f.roofs[2]!.setEnabled(false);
  await f.later();
  expect(standin.isEnabled()).toBe(false);
  expect(f.roofs[0]!.visibility).toBe(1);
  f.once();
  f.engine.dispose();
});

test('masks, layers and dispose give the originals back; state changes regroup', async () => {
  const f = fixture();
  await f.start();
  const shown = () => expect(f.roofs.map(m => m.visibility)).toEqual([1, 1, 1]);
  setHiddenBuildingMask(f.scene, [
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
  ]);
  f.tick();
  shown();
  expect(f.standins()[0]!.isEnabled()).toBe(false);
  setHiddenBuildingMask(f.scene, []);
  f.tick();
  expect(f.roofs[0]!.visibility).toBe(0);

  for (const mesh of [...f.roofs, ...f.walls]) mesh.receiveShadows = true;
  await f.later();
  f.once();
  await f.later();
  expect(f.roofs[0]!.visibility).toBe(0);
  expect(f.standins().length).toBe(1);
  expect(f.standins()[0]!.receiveShadows).toBe(true);
  f.once();

  f.camera.layerMask &= ~layerBit('buildings');
  f.tick();
  shown();
  expect(f.standins()).toEqual([]);
  f.camera.layerMask |= layerBit('buildings');
  f.tick();
  expect(f.standins().length).toBe(1);
  f.models.dispose();
  shown();
  expect(f.standins()).toEqual([]);
  expect(f.scene.materials).toContain(f.roofs[0]!.material!);
  f.engine.dispose();
});

test('another tile keeps built stand-ins; unloading frees the material before the next frame', async () => {
  const f = fixture();
  await f.start();
  const first = f.standins()[0]!;
  const material = f.roofs[0]!.material as StandardMaterial;
  const other = [600, 610].map(x => part(f.scene, marker(x), x, material));
  f.world.chunkMeshes.set('2_1', other);
  f.world.staticMeshes = [...f.world.staticMeshes, ...other];
  f.world.meshRevision++;
  f.tick();
  expect(f.standins()).toContain(first);
  expect(f.standins().length).toBe(2);

  // world.ts disposes the tile, then immediately asks who still uses its materials.
  const unloaded = f.world.chunkMeshes.get('1_1')!;
  unloaded[1]!.dispose(false, false);
  expect(unloaded[0]!.visibility).toBe(1);
  for (const mesh of unloaded) mesh.dispose(false, false);
  expect(first.isDisposed()).toBe(true);
  expect(material.getBindedMeshes().every(m => !unloaded.includes(m) && m !== first)).toBe(true);
  f.world.chunkMeshes.delete('1_1');
  f.world.staticMeshes = other;
  f.world.meshRevision++;
  f.tick();
  f.once();
  f.engine.dispose();
});
