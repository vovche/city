import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { expect, spyOn, test } from 'bun:test';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { parseSite, selectLod } from '../../src/render/okh-art/model-sites';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { AssetContainer } from '@babylonjs/core/assetContainer';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { LoadedWorld } from '../../src/render/world';
import type { CityArt } from '../../src/render/okh-art/textures';
import { layerBit } from '../../src/render/layers';
import { createBatch } from '../../src/render/okh-art/model-batch';
import { createCityModels } from '../../src/render/okh-art/models';

test('NB3 proxy parts share one world pose, preserving signed centimetres and Babylon yaw', () => {
  const name = 'static/okhtyrka/nb3/house/-157/17/411/15708';
  const site = parseSite(name + '.001')!;
  expect(site.key).toBe(name);
  expect(parseSite(name)?.key).toBe(name);
  expect(parseSite(name + 'x')).toBeNull();
  const front = Vector3.TransformCoordinates(new Vector3(0, 0, 1), site.matrix);
  expect(front.x).toBeCloseTo(-0.57);
  expect(front.y).toBeCloseTo(0.17);
  expect(front.z).toBeCloseTo(4.11);
});

test('all profiles reach all three LODs with hysteresis on departure', () => {
  for (const [q, mid, far, out] of [
    ['low', 25, 65, 100],
    ['medium', 45, 100, 160],
    ['high', 65, 155, 245],
    ['film', 165, 340, 600],
  ] as const) {
    expect([0, mid, far, out].map(d => selectLod('house', q, d))).toEqual([0, 1, 2, null]);
    expect(selectLod('station', q, out)).toBe(2);
  }
  expect(selectLod('house', 'high', 52, 0)).toBe(0);
  expect(selectLod('house', 'high', 52, 1)).toBe(1);
});

function fixture() {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const camera = new FreeCamera('camera', Vector3.Zero(), scene);
  const name = 'static/okhtyrka/nb3/house/0/0/300/0';
  const parts = [name, name + '.001', name.replace('300', '800')].map(n => CreateBox(n, {}, scene));
  const staged = CreateBox(name, {}, scene);
  const world = {
    staticMeshes: parts,
    meshRevision: 0,
    outdoorRevision: 0,
  } as unknown as LoadedWorld;
  const bindings = new Map<string, (t: Texture) => void>();
  const lod = { url: 'data/test.glb', materials: { brick: 'paint' }, lights: { night: 'lamp' } };
  const art = {
    quality: 'low',
    catalog: { objects: { house: { lods: [lod, lod, lod] } } },
    watch(key: string, apply: (t: Texture) => void) {
      bindings.set(key, apply);
      return () => bindings.delete(key);
    },
  } as unknown as CityArt;
  const tick = () => scene.onBeforeRenderObservable.notifyObservers(scene);
  function load() {
    const group = new AssetContainer(scene);
    const source = CreateBox('brick', {}, scene);
    source.setVerticesData('uv2', source.getVerticesData('uv')!);
    const material = new PBRMaterial('brick', scene);
    source.material = material;
    group.meshes.push(source);
    group.materials.push(material);
    group.removeAllFromScene();
    return group;
  }
  return { engine, scene, camera, parts, staged, world, bindings, art, tick, load };
}

test('waits for UV0 paint and UV1 night bake before replacing only live proxies, restores layers and revisions', async () => {
  const { engine, scene, camera, parts, staged, world, bindings, art, tick, load } = fixture();
  let imports = 0;
  const models = createCityModels(
    scene,
    art,
    () => world,
    'night',
    async () => {
      imports++;
      return load();
    },
  );
  tick();
  await Bun.sleep(1);
  const tex = new Texture(null, scene);
  tex.isReady = () => true;
  bindings.get('paint')!(tex);
  tick();
  expect(parts.every(p => p.visibility === 1)).toBe(true);
  bindings.get('lamp')!(tex);
  tick();
  expect(imports).toBe(1);
  expect(parts.every(p => p.visibility === 0)).toBe(true);
  expect(staged.isEnabled()).toBe(true);
  expect((scene.meshes.find(m => m.name.startsWith('hero/nb3/')) as Mesh).thinInstanceCount).toBe(
    2,
  );
  camera.layerMask &= ~layerBit('buildings');
  tick();
  expect(parts.every(p => p.visibility === 1)).toBe(true);
  camera.layerMask |= layerBit('buildings');
  tick();
  await Bun.sleep(1);
  for (const bind of bindings.values()) bind(tex);
  tick();
  expect(parts[0]!.visibility).toBe(0);
  world.staticMeshes = [parts[2]!];
  world.meshRevision++;
  tick();
  expect(parts[0]!.visibility).toBe(1);
  expect(parts[2]!.visibility).toBe(0);
  models.dispose();
  expect(parts[2]!.visibility).toBe(1);
  expect(bindings.size).toBe(0);
  engine.dispose();
});

test('holds the current building during a quality-driven LOD change and drops a late result after world replacement', async () => {
  const { engine, scene, parts, world, bindings, art, tick, load } = fixture();
  let current: LoadedWorld | null = world;
  for (const part of parts) part.name = part.name.replace(/\/(300|800)\//, '/3000/');
  let finish!: (c: AssetContainer) => void;
  let requests = 0;
  const models = createCityModels(
    scene,
    art,
    () => current,
    'night',
    async () => {
      if (!requests++) return load();
      return new Promise<AssetContainer>(resolve => {
        finish = resolve;
      });
    },
  );
  tick();
  await Bun.sleep(1);
  const tex = new Texture(null, scene);
  tex.isReady = () => true;
  for (const bind of bindings.values()) bind(tex);
  tick();
  expect(parts[0]!.visibility).toBe(0);
  Object.assign(art, { quality: 'film' });
  tick();
  expect(requests).toBe(2);
  expect(parts[0]!.visibility).toBe(0);
  current = null;
  tick();
  expect(parts.every(p => p.visibility === 1)).toBe(true);
  const result = load(),
    late = result.meshes[0]!;
  finish(result);
  await Bun.sleep(1);
  expect(late.isDisposed()).toBe(true);
  expect(bindings.size).toBe(0);
  models.dispose();
  engine.dispose();
});

test('a missing bake channel leaves the original enabled and disposes the incomplete import', async () => {
  const { engine, scene, parts, world, bindings, art, tick, load } = fixture();
  const broken = load();
  const piece = broken.meshes[0]! as Mesh;
  piece.removeVerticesData('uv2');
  const models = createCityModels(
    scene,
    art,
    () => world,
    'night',
    async () => broken,
  );
  tick();
  await Bun.sleep(1);
  tick();
  expect(parts.every(p => p.visibility === 1)).toBe(true);
  expect(piece.isDisposed()).toBe(true);
  expect(bindings.size).toBe(0);
  models.dispose();
  engine.dispose();
});

test('retries a failed model at the same LOD when the profile changes', async () => {
  const { engine, scene, parts, world, art, tick, load } = fixture();
  let requests = 0;
  const models = createCityModels(
    scene,
    art,
    () => world,
    'night',
    async () => {
      if (!requests++) throw new Error('missing model');
      return load();
    },
  );
  tick();
  await Bun.sleep(1);
  expect(parts.every(p => p.visibility === 1)).toBe(true);
  Object.assign(art, { quality: 'high' });
  tick();
  await Bun.sleep(1);
  expect(requests).toBe(2);
  models.dispose();
  engine.dispose();
});

test('load and shader timeouts survive a paused tab but still fail genuine stalls', async () => {
  const { engine, scene, bindings, art, load } = fixture();
  let now = 0;
  let compiled = false;
  const clock = spyOn(performance, 'now').mockImplementation(() => now);
  const shader = spyOn(ShaderMaterial.prototype, 'isReadyForSubMesh').mockImplementation(
    () => compiled,
  );
  try {
    const tex = new Texture(null, scene);
    const create = async (loader = async () => load()) => {
      const lod = art.catalog.objects.house.lods[0]!;
      const batch = createBatch(scene, art, 'shop/0', lod, 'night', loader, () => {});
      await Bun.sleep(0);
      return batch;
    };
    const finishTextures = () => {
      for (const bind of bindings.values()) bind(tex);
    };

    // Everything finished while rendering was paused.
    compiled = true;
    const loaded = await create();
    finishTextures();
    now += 60_000;
    expect(loaded.available()).toBe(true);
    loaded.dispose();

    // Shader preparation was interrupted by the pause.
    compiled = false;
    const suspended = await create();
    finishTextures();
    expect(suspended.available()).toBe(false);
    now += 60_000;
    expect(suspended.available()).toBe(false);
    expect(suspended.failed()).toBe(false);
    compiled = true;
    expect(suspended.available()).toBe(true);
    suspended.dispose();

    // Shaders that never compile during active rendering.
    compiled = false;
    const stuck = await create();
    finishTextures();
    for (let i = 0; i <= 31; i++, now += 1000) expect(stuck.available()).toBe(false);
    expect(stuck.failed()).toBe(true);
    expect(bindings.size).toBe(0);

    // Textures or GLB that never arrive.
    for (const stalled of [await create(), await create(() => new Promise(() => {}))]) {
      now += 30_001;
      expect(stalled.available()).toBe(false);
      expect(stalled.failed()).toBe(true);
    }
    expect(bindings.size).toBe(0);
  } finally {
    clock.mockRestore();
    shader.mockRestore();
    engine.dispose();
  }
});
