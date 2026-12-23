import { afterEach, beforeEach, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { installStaticTiles, staticTiles } from '../../src/render/static-tiles';
import type { LoadedWorld } from '../../src/render/world';

let engine: NullEngine;
let scene: Scene;
let world: {
  chunkMeshes: Map<string, AbstractMesh[]>;
  meshRevision: number;
  outdoorRevision: number;
};
let editing: boolean;

beforeEach(() => {
  engine = new NullEngine();
  scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const camera = new FreeCamera('eye', new Vector3(0, 2, 0), scene);
  camera.setTarget(new Vector3(0, 2, -10));
  camera.maxZ = 500;
  world = { chunkMeshes: new Map([['a', []]]), meshRevision: 0, outdoorRevision: 0 };
  editing = false;
  installStaticTiles(scene, () => (editing ? null : (world as unknown as LoadedWorld)));
});
afterEach(() => {
  staticTiles.enabled = true;
  scene.dispose();
  engine.dispose();
});

/** A frozen tile mesh, or a loose one that Babylon has to look after. */
function box(name: string, x: number, z: number, size = 1, tile = true): Mesh {
  const mesh = CreateBox(name, { size }, scene);
  mesh.position.set(x, 2, z);
  mesh.material = new StandardMaterial(name, scene);
  if (!tile) return mesh;
  mesh.freezeWorldMatrix();
  mesh.doNotSyncBoundingInfo = true;
  world.chunkMeshes.get('a')!.push(mesh);
  world.meshRevision++;
  return mesh;
}
const active = (): string[] => {
  scene.render();
  const list = scene.getActiveMeshes();
  return list.data
    .slice(0, list.length)
    .map(m => m.name)
    .sort();
};

test('shows what is in view, tile meshes and others alike', () => {
  box('ahead', 0, -20);
  box('behind', 0, 20);
  box('loose', 1, -20, 1, false);
  box('loose behind', 1, 20, 1, false);
  expect(active()).toEqual(['ahead', 'loose']);
  staticTiles.enabled = false;
  expect(active()).toEqual(['ahead', 'loose']);
});

test('a hidden, disabled or transparent-to-nothing mesh stays out and returns', () => {
  const mesh = box('house', 0, -20);
  for (const [off, on] of [
    [() => (mesh.isVisible = false), () => (mesh.isVisible = true)],
    [() => mesh.setEnabled(false), () => mesh.setEnabled(true)],
    [() => (mesh.visibility = 0), () => (mesh.visibility = 1)],
    [() => (mesh.layerMask = 0), () => (mesh.layerMask = 0x0fffffff)],
  ] as const) {
    off();
    expect(active()).toEqual([]);
    on();
    expect(active()).toEqual(['house']);
  }
});

test('tiles that come and go are followed, also when the number of meshes stays the same', () => {
  const first = box('first', 0, -20);
  expect(active()).toEqual(['first']);
  world.chunkMeshes.set('a', []);
  first.dispose();
  box('second', 0, -20);
  expect(active()).toEqual(['second']);
  box('staged', 2, -20, 1, false);
  expect(active()).toEqual(['second', 'staged']);
});

test('a loading tile adds and drops meshes in any order', () => {
  box('house', 0, -20);
  const a = box('a', 1, -20, 1, false);
  const b = box('b', 2, -20, 1, false);
  expect(active()).toEqual(['a', 'b', 'house']);
  const early = box('gone before it was seen', 3, -20, 1, false);
  a.dispose();
  box('c', 4, -20, 1, false);
  early.dispose();
  expect(active()).toEqual(['b', 'c', 'house']);
  b.dispose();
  expect(active()).toEqual(['c', 'house']);
});

test('a mesh that starts moving without a signal is noticed within seconds', () => {
  const mesh = box('gate', 0, 20);
  expect(active()).toEqual([]);
  mesh.unfreezeWorldMatrix();
  mesh.doNotSyncBoundingInfo = false;
  mesh.position.z = -20;
  expect(active()).toEqual(['gate']);
});

test('the editor gets the normal walk', () => {
  const mesh = box('house', 0, 20);
  expect(active()).toEqual([]);
  editing = true;
  mesh.unfreezeWorldMatrix();
  mesh.doNotSyncBoundingInfo = false;
  mesh.position.z = -20;
  expect(active()).toEqual(['house']);
});

test('a long mesh beside the view is not drawn although its sphere reaches in', () => {
  const road = CreateBox('road', { width: 1, height: 1, depth: 400 }, scene);
  road.position.set(0, 2, 230);
  road.freezeWorldMatrix();
  road.doNotSyncBoundingInfo = true;
  road.scaling.setAll(1);
  world.chunkMeshes.get('a')!.push(road);
  world.meshRevision++;
  expect(active()).toEqual([]);
});
