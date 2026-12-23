import { expect, test } from 'bun:test';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { AssetContainer } from '@babylonjs/core/assetContainer';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import '@babylonjs/core/Culling/ray';
import { Scene } from '@babylonjs/core/scene';
import { Editor } from '../../src/build/editor';
import { setHiddenBuildingMask } from '../../src/render/building-mask';
import { setCityViewMode } from '../../src/render/city-view';
import { layerBit } from '../../src/render/layers';
import { createCityModels } from '../../src/render/okh-art/models';
import type { CityArt } from '../../src/render/okh-art/textures';
import { setViewSlice } from '../../src/render/view-clip';
import type { LoadedWorld } from '../../src/render/world';

const HOUSE = new Vector3(5, 0, -20);

async function replacedHouse() {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const camera = new FreeCamera('camera', new Vector3(5, 18, -4), scene);
  camera.setTarget(new Vector3(5, 2, -20));
  const proxy = CreateBox('static/okhtyrka/nb3/house/500/0/-2000/0', { size: 4 }, scene);
  proxy.position.copyFrom(HOUSE);
  proxy.computeWorldMatrix(true);
  const world = {
    staticMeshes: [proxy],
    meshRevision: 0,
    outdoorRevision: 0,
  } as unknown as LoadedWorld;
  const lod = { url: 'data/test.glb', materials: {}, lights: { night: 'lamp' } };
  const bindings: ((t: Texture) => void)[] = [];
  const art = {
    quality: 'high',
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
      const source = CreateBox('brick', { size: 4 }, scene);
      source.setVerticesData('uv2', source.getVerticesData('uv')!);
      source.material = new PBRMaterial('brick', scene);
      group.meshes.push(source);
      group.materials.push(source.material);
      group.removeAllFromScene();
      return group;
    },
  );
  const tex = new Texture(null, scene);
  tex.isReady = () => true;
  async function settle() {
    scene.render();
    await Bun.sleep(1);
    for (const bind of bindings) bind(tex);
    scene.render();
  }
  await settle();
  const hero = () =>
    scene.meshes.find(m => m.name.startsWith('hero/nb3/') && m.isEnabled()) as Mesh | undefined;
  const drawn = () => scene.getActiveMeshes().data.slice(0, scene.getActiveMeshes().length);
  function dispose() {
    models.dispose();
    engine.dispose();
  }
  return { scene, camera, proxy, hero, drawn, settle, dispose };
}

test('the editor click on the roof of a replaced house resolves to that house, not the ground', async () => {
  const { scene, camera, proxy, hero, drawn, dispose } = await replacedHouse();
  expect(hero()?.thinInstanceCount).toBe(1);
  expect(drawn()).not.toContain(proxy);
  expect(drawn()).toContain(hero()!);
  const editor = { o: { scene }, camera: { camera, groundPoint: () => ({ x: 999, z: 999 }) } };
  const engine = scene.getEngine();
  const [x, z] = Editor.prototype.pointAt.call(
    editor as unknown as Editor,
    engine.getRenderWidth() / 2,
    engine.getRenderHeight() / 2,
  )!;
  expect(x).toBeCloseTo(5, 1);
  expect(z).toBeCloseTo(-20, 1);
  dispose();
});

test('hidden, sliced, planning views and the layer toggle drop the replacement at once', async () => {
  const { scene, camera, proxy, hero, drawn, settle, dispose } = await replacedHouse();
  const around = (cx: number) =>
    [
      [cx - 2, -22],
      [cx + 2, -22],
      [cx + 2, -18],
      [cx - 2, -18],
    ] as const;
  const toggles: [() => void, () => void][] = [
    [() => setHiddenBuildingMask(scene, [around(5)]), () => setHiddenBuildingMask(scene, [])],
    [() => setViewSlice(scene, 3), () => setViewSlice(scene, null)],
    [() => setCityViewMode(scene, 'urban'), () => setCityViewMode(scene, 'reality')],
  ];
  for (const [on, off] of toggles) {
    on();
    scene.render();
    expect(hero()).toBeUndefined();
    expect(drawn()).toContain(proxy);
    off();
    await settle();
    expect(hero()?.thinInstanceCount).toBe(1);
    expect(drawn()).not.toContain(proxy);
  }
  setHiddenBuildingMask(scene, [around(50)]);
  scene.render();
  expect(hero()?.thinInstanceCount).toBe(1);
  camera.layerMask &= ~layerBit('buildings');
  proxy.layerMask = layerBit('buildings');
  scene.render();
  expect(hero()).toBeUndefined();
  expect(drawn()).not.toContain(proxy);
  dispose();
  expect(proxy.visibility).toBe(1);
});
