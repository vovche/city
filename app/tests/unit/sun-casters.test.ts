import { afterEach, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { Scene } from '@babylonjs/core/scene';
import { castsSunShadow, selectSunCasters } from '../../src/render/sun/sun-casters';
import { createSunShadows } from '../../src/render/sun/sun-shadows';
import { raiseCasterRevision } from '../../src/render/sun/caster-revision';
import { signatureOf, sunMapState } from '../../src/render/sun/sun-map';
import { aimSunView, createSunView } from '../../src/render/sun/sun-view';
import { createLighting } from '../../src/render/lighting';

let scene: Scene;
afterEach(() => scene.dispose());

function setup() {
  scene = new Scene(new NullEngine());
  scene.activeCamera = new FreeCamera('cam', new Vector3(0, 2, 0), scene);
  const mesh = (material: string, x = 0, name = 'static/okhtyrka/' + material): Mesh => {
    const box = CreateBox(name, { size: 4 }, scene);
    box.position.x = x;
    box.material = new StandardMaterial(material, scene);
    box.computeWorldMatrix(true);
    return box;
  };
  return { mesh };
}

test('houses, fences and trees cast; ground, glass and wall trimmings do not', () => {
  const { mesh } = setup();
  for (const name of ['house_brick_red', 'roof_tin', 'fence_wood'])
    expect([name, castsSunShadow(mesh(name))]).toEqual([name, true]);
  for (const name of ['road_major', 'terrain', 'water', 'window_frame'])
    expect([name, castsSunShadow(mesh(name))]).toEqual([name, false]);
  const tree = mesh('tree_foliage_oak');
  tree.metadata = { volumetricTree: true };
  expect(castsSunShadow(tree)).toBe(true);
});

test('a mesh is judged again when it gets another material', () => {
  const { mesh } = setup();
  const wall = mesh('house_brick_red', 0, 'part');
  expect(castsSunShadow(wall)).toBe(true);
  wall.material = new StandardMaterial('road_major', scene);
  expect(castsSunShadow(wall)).toBe(false);
});

test('only visible casters near the player are drawn', () => {
  const { mesh } = setup();
  const near = mesh('house_brick_red', 10);
  mesh('house_brick_red', 900);
  mesh('house_brick_red', 20).setEnabled(false);
  mesh('house_brick_red', 30).isVisible = false;
  const layered = mesh('house_brick_red', 40);
  layered.layerMask = 0x10;
  scene.activeCamera!.layerMask = 0x0fffffff & ~0x10;
  const view = aimSunView(
    createSunView(),
    { x: 0, y: 0, z: 0 },
    { x: 1, y: 1, z: 0 },
    { radiusM: 100, mapSize: 1024 },
  );
  expect(selectSunCasters(scene, view, [])).toEqual([near]);
});

test('triangles taken out of a standing mesh make the map out of date', () => {
  const { mesh } = setup();
  const casters = [mesh('fence_wood'), mesh('house_brick_red')];
  const before = signatureOf(scene, casters);
  expect(signatureOf(scene, casters)).toBe(before);
  raiseCasterRevision(scene);
  expect(signatureOf(scene, casters)).not.toBe(before);
  expect(signatureOf(scene, casters)).toBe(signatureOf(scene, casters));
});

test('an engine that cannot compare depth keeps the city without the map', () => {
  setup();
  const shadows = createSunShadows(scene, createLighting(scene).sun);
  expect(shadows.setQuality('high')).toBe(false);
  expect(sunMapState(scene)).toBeUndefined();
  shadows.update({ x: 0, y: 2, z: 0 });
  expect(shadows.redraws()).toBe(0);
  shadows.dispose();
});
