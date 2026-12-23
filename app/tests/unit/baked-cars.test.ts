import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import '@babylonjs/core/Meshes/instancedMesh';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { disposeBakedCar, takeBakedCars } from '../../src/app/baked-cars';
import { hideBakedParkedCars, isBakedParkedMesh } from '../../src/drive/parked-mask';
import { mergeOutdoorBatches } from '../../src/render/outdoor-batches';

let engine: NullEngine;
let scene: Scene;
beforeEach(() => {
  engine = new NullEngine();
  scene = new Scene(engine);
});
afterEach(() => {
  scene.dispose();
  engine.dispose();
});

function box(name: string, material = name.split('/').at(-1)!): Mesh {
  const mesh = CreateBox(name, { size: 2 }, scene);
  mesh.material = new StandardMaterial(material, scene);
  return mesh;
}
const world = (meshes: AbstractMesh[]) => ({
  staticMeshes: [...meshes],
  outdoorMeshes: [...meshes],
  outdoorRevision: 0,
});
const cityTile = () =>
  world(
    ['car_white', 'car_glass', 'car_light_red', 'wall_a', 'wall_b', 'roof'].map(name =>
      box('static/okhtyrka/' + name),
    ),
  );
const drawn = (meshes: readonly AbstractMesh[]) =>
  meshes.filter(mesh => mesh.isEnabled() && mesh.isVisible);

describe('baked parked cars', () => {
  test('leave the tile before batching, and what is drawn stays the same', () => {
    const before = cityTile();
    mergeOutdoorBatches(scene, before);
    hideBakedParkedCars(before.staticMeshes);

    const after = cityTile();
    const cars = takeBakedCars(after);
    expect(cars.map(mesh => mesh.name)).toEqual([
      'static/okhtyrka/car_white',
      'static/okhtyrka/car_glass',
      'static/okhtyrka/car_light_red',
    ]);
    expect(after.outdoorRevision).toBe(1);
    const materials = cars.map(mesh => mesh.material!);
    cars.forEach(disposeBakedCar);
    // The tile owner still releases them; a material may have users in another tile.
    for (const material of materials) expect(scene.materials).toContain(material);
    mergeOutdoorBatches(scene, after);

    expect(after.staticMeshes.some(isBakedParkedMesh)).toBe(false);
    const shape = (mesh: AbstractMesh) => [mesh.getTotalVertices(), mesh.material!.name];
    expect(drawn(after.staticMeshes).map(shape)).toEqual(drawn(before.staticMeshes).map(shape));
    expect(drawn(after.outdoorMeshes)).toEqual(drawn(after.staticMeshes));
  });

  test('forgets their intended visibility, so a hidden tile cannot reveal them', () => {
    const tile = cityTile();
    const intended = new Map(tile.staticMeshes.map(mesh => [mesh, true]));
    const cars = takeBakedCars(tile, intended);
    expect(cars.some(car => intended.has(car))).toBe(false);
    expect([...intended.keys()]).toEqual(tile.staticMeshes);
  });

  test('keeps meshes that only share a material name, hold others or have copies', () => {
    const lamp = box('static/okhtyrka/lamp', 'car_light');
    const parent = box('static/okhtyrka/car_red');
    box('static/okhtyrka/mirror').parent = parent;
    const source = box('static/okhtyrka/car_blue');
    source.createInstance('copy');
    const tile = world([lamp, parent, source]);
    expect(takeBakedCars(tile)).toEqual([]);
    expect(tile.staticMeshes).toHaveLength(3);
    expect(tile.outdoorRevision).toBe(0);
  });

  test('never empties a tile', () => {
    const tile = world([box('static/okhtyrka/car_red')]);
    expect(takeBakedCars(tile)).toEqual([]);
    expect(tile.staticMeshes).toHaveLength(1);
  });
});
