import { afterEach, beforeEach, expect, spyOn, test } from 'bun:test';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { Scene } from '@babylonjs/core/scene';
import type { Session } from '../../src/app/session';
import { createVending, MACHINES } from '../../src/app/vending';
import { createMachines } from '../../src/render/vending-mesh';

let scene: Scene;
beforeEach(() => {
  scene = new Scene(new NullEngine());
  scene.useRightHandedSystem = true;
});
afterEach(() => {
  const engine = scene.getEngine();
  scene.dispose();
  engine.dispose();
});

const west = { x: -124.25, y: 9.14, z: 91.4, yaw: -0.75 };
const east = { x: 1189.74, y: -2.05, z: -421.2, yaw: 2.9 };

function placement({ x, y, z, yaw }: typeof west) {
  return Matrix.Compose(
    Vector3.One(),
    Quaternion.RotationYawPitchRoll(yaw, 0, 0),
    new Vector3(x, y, z),
  );
}

test('the lone vending machine uses the original placement without an instance buffer', () => {
  const machines = createMachines(scene);
  const mesh = scene.meshes[0] as Mesh;
  const geometry = mesh.geometry;
  expect(mesh.isEnabled()).toBeFalse();
  for (const place of [west, west, east, { ...east, y: 6.7 }]) {
    machines.set([place]);
    expect(mesh.isEnabled()).toBeTrue();
    expect(mesh.hasThinInstances).toBeFalse();
    expect(mesh.computeWorldMatrix(true).m).toEqual(placement(place).m);
    expect(mesh.geometry).toBe(geometry);
  }
  machines.set([]);
  expect(mesh.isEnabled()).toBeFalse();
  machines.dispose();
  expect(scene.meshes).toHaveLength(0);
  expect(scene.materials).toHaveLength(0);
});

test('additional machines share geometry and material and hide while out of range', () => {
  const machines = createMachines(scene);
  const visible = () => scene.meshes.filter(mesh => mesh.isEnabled());
  machines.set([west, east]);
  expect(visible()).toHaveLength(2);
  const first = scene.meshes[0] as Mesh;
  const second = scene.meshes[1] as Mesh;
  expect(first.geometry).toBe(second.geometry);
  expect(first.material).toBe(second.material);
  expect(second.computeWorldMatrix(true).m).toEqual(placement(east).m);

  machines.set([east]);
  expect(visible()).toEqual([first]);
  expect(first.computeWorldMatrix(true).m).toEqual(placement(east).m);
  machines.set([]);
  expect(visible()).toHaveLength(0);
  machines.set([east, west]);
  expect(visible()).toEqual([first, second]);
  expect(second.computeWorldMatrix(true).m).toEqual(placement(west).m);

  machines.dispose();
  expect(scene.meshes).toHaveLength(0);
  expect(scene.materials).toHaveLength(0);
  expect(scene.geometries).toHaveLength(0);
});

test('all 27 boxes keep the same vertex and index bytes without temporary meshes', () => {
  const removed: string[] = [];
  scene.onMeshRemovedObservable.add(mesh => removed.push(mesh.name));
  const machines = createMachines(scene);
  const mesh = scene.meshes[0] as Mesh;
  expect(mesh.getTotalVertices()).toBe(648);
  expect(mesh.getTotalIndices()).toBe(972);
  expect(mesh.getVerticesDataKinds().sort()).toEqual(['color', 'normal', 'position']);
  // The merged CreateBox meshes, in draw order and at GPU precision.
  const hash = new Bun.CryptoHasher('sha256');
  for (const kind of ['position', 'normal', 'color'])
    hash.update(new Float32Array(mesh.getVerticesData(kind)!));
  hash.update(new Uint16Array(mesh.getIndices()!));
  expect(hash.digest('hex')).toBe(
    'f79c84b49dbf4a394cc4a5fa758935769cd670811419275c5f9e19cdcb9dad79',
  );
  expect(removed).toEqual([]);
  machines.dispose();
});

test('moving out of range and back reuses the mesh but reads fresh ground', () => {
  const camera = new FreeCamera('view', Vector3.Zero(), scene);
  scene.activeCamera = camera;
  const dispose: (() => void)[] = [];
  let y = 4;
  const vending = createVending({
    scene,
    collision: {},
    walker: { groundAt: () => y },
    onDispose: (fn: () => void) => dispose.push(fn),
  } as unknown as Session);
  let now = 0;
  const clock = spyOn(performance, 'now').mockImplementation(() => now);
  function visit(spot: (typeof MACHINES)[number], away = 0) {
    now += 500;
    camera.position.set(spot.x + away, 10, spot.z);
    camera.getViewMatrix(true);
    vending.frame();
  }
  try {
    const first = MACHINES[0]!;
    const other = MACHINES[1]!;
    visit(first, 151);
    expect(scene.meshes).toHaveLength(0);
    visit(first, 149);
    const mesh = scene.meshes[0]!;
    expect(mesh.computeWorldMatrix(true).m).toEqual(placement({ ...first, y }).m);
    y = 8.5;
    visit(first);
    expect(mesh.computeWorldMatrix(true).m).toEqual(placement({ ...first, y }).m);
    visit(first, 151);
    expect(mesh.isEnabled()).toBeFalse();
    visit(other);
    expect(scene.meshes).toEqual([mesh]);
    expect(mesh.computeWorldMatrix(true).m).toEqual(placement({ ...other, y }).m);
  } finally {
    clock.mockRestore();
    for (const fn of dispose) fn();
  }
  expect(scene.meshes).toHaveLength(0);
});
