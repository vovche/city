import { afterEach, beforeEach, expect, test } from 'bun:test';
import { AssetContainer } from '@babylonjs/core/assetContainer';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { Scene } from '@babylonjs/core/scene';
import { PEOPLE_VARIANTS } from '../../src/render/avatars/people-variants';
import { createCrowdPool, type CrowdPool } from '../../src/render/crowd-pool';

let engine: NullEngine;
let scene: Scene;
let pool: CrowdPool;
const variant = PEOPLE_VARIANTS[0]!;

beforeEach(() => {
  engine = new NullEngine();
  scene = new Scene(engine);
  pool = createCrowdPool(scene);
});
afterEach(() => {
  scene.dispose();
  engine.dispose();
});

function template(): AssetContainer {
  const container = new AssetContainer(scene);
  const mesh = CreateBox('person', {}, scene);
  mesh.material = new StandardMaterial('person', scene);
  container.meshes.push(mesh);
  container.rootNodes.push(mesh);
  container.removeAllFromScene();
  return container;
}

test('a figure that left is reused, under the new name, only for the same look', () => {
  const [a, b] = [template(), template()];
  const first = pool.take(a, variant, 'ped-1');
  const root = first.root;
  first.dispose();
  expect(root.isEnabled()).toBe(false);
  expect(pool.take(b, variant, 'ped-2').root).not.toBe(root);
  const again = pool.take(a, variant, 'ped-3');
  expect(again.root).toBe(root);
  expect(root.name).toBe('ped-3');
  expect(root.isEnabled()).toBe(true);
  expect(pool.take(a, variant, 'ped-4').root).not.toBe(root);
});

test('disposing twice does not hand one figure to two pedestrians', () => {
  const container = template();
  const first = pool.take(container, variant, 'ped-1');
  first.dispose();
  first.dispose();
  const [x, y] = [2, 3].map(id => pool.take(container, variant, `ped-${id}`));
  expect(x!.root).not.toBe(y!.root);
  // Nor does the first owner switch off a figure that is already someone else's.
  first.dispose();
  expect(x!.root.isEnabled()).toBe(true);
});

test('the number of idle figures is limited and nothing is left behind', () => {
  const container = template();
  const before = scene.meshes.length;
  const crowd = Array.from({ length: 50 }, (_, i) => pool.take(container, variant, `ped-${i}`));
  for (const visual of crowd) visual.dispose();
  expect(scene.meshes.length - before).toBe(32);
  const last = pool.take(container, variant, 'ped-last');
  pool.dispose();
  expect(scene.meshes.length - before).toBe(1);
  last.dispose();
  expect(scene.meshes.length).toBe(before);
});
