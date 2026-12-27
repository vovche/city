import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Scene } from '@babylonjs/core/scene';
import { createCityCollision } from '../../src/drive/city-collision';
import { FLOAT_DRAFT_M } from '../../src/drive/water-rules';
import { SURFACE_CLEARANCE_M } from '../../src/drive/car-ground';
import { createSurfaceIndex } from '../../src/drive/surface-index';

mock.module('../../src/drive/drive-hud', () => ({
  createDriveHud: () => ({ update() {}, setActive() {}, dispose() {} }),
}));
const fakeElement = (): Record<string, unknown> => ({ style: {}, append() {}, remove() {} });
const globals = globalThis as Record<string, unknown>;
const realDocument = globals.document;
const { createDriveMode } = await import('../../src/drive/drive');

const scenes: Scene[] = [];
const engines: NullEngine[] = [];
beforeEach(() => {
  globals.document = {
    createElement: fakeElement,
    body: { append() {} },
    addEventListener() {},
    removeEventListener() {},
  };
});
afterEach(() => {
  for (const scene of scenes) scene.dispose();
  for (const engine of engines) engine.dispose();
  scenes.length = 0;
  engines.length = 0;
  if (realDocument === undefined) delete globals.document;
  else globals.document = realDocument;
});

function sceneFor(): Scene {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  engines.push(engine);
  scenes.push(scene);
  return scene;
}

function roadMesh(scene: Scene, y: number): Mesh {
  const mesh = new Mesh('road', scene);
  const data = new VertexData();
  data.positions = [-30, y, -30, 30, y, -30, 30, y, 30, -30, y, 30];
  data.indices = [0, 1, 2, 0, 2, 3];
  data.applyToMesh(mesh);
  mesh.material = new StandardMaterial('road_major', scene);
  return mesh;
}

const surface = {
  spawn: { x: 0, z: 0, yaw: 0 },
  terrain: {
    x0: -1000,
    z0: -1000,
    cell: 2000,
    n: 1,
    heights: [
      [10, 10],
      [10, 10],
    ],
  },
  buildings: [],
};

test('a stopped car keeps the same pose and resumes from rest', () => {
  const car = createDriveMode(sceneFor(), surface as any);
  car.setActive(true);
  for (let i = 0; i < 50; i++) car.update(1 / 60, 1, 0.2, false);
  const before = car.pose();
  expect(before.speed).toBeGreaterThan(1);
  car.stop();
  expect(car.pose()).toEqual({ ...before, speed: 0 });
  expect(car.motion()).toMatchObject({ throttle: 0, forward: 0, travel: 0, slide: 0 });
  car.update(1 / 60, 1, 0, false);
  expect(car.pose().speed).toBeGreaterThan(0);
  expect(car.pose().speed).toBeLessThan(1);
});

describe('M2: hero car rests on the rendered road surface', () => {
  test('place/update follow the raised road mesh instead of DEM + ROAD_LIFT', () => {
    const scene = sceneFor();
    const index = createSurfaceIndex();
    index.addTile('t0', [roadMesh(scene, 10.3)]);
    const car = createDriveMode(scene, surface as any, undefined, undefined, index);
    car.place(0, 0, 0);
    expect(car.pose().y).toBeCloseTo(10.3 + SURFACE_CLEARANCE_M, 5);
    car.setActive(true);
    for (let i = 0; i < 30; i++) car.update(1 / 60, 0, 0, false);
    expect(car.pose().y).toBeCloseTo(10.3 + SURFACE_CLEARANCE_M, 5);
  });

  test('without rendered surfaces the DEM + ROAD_LIFT fallback is unchanged', () => {
    const car = createDriveMode(sceneFor(), surface as any);
    car.place(0, 0, 0);
    expect(car.pose().y).toBeCloseTo(10.2, 5);
  });
});

describe('placing the car on a bridge', () => {
  const crossing = { ...surface, bridges: [[3, 0, -20, 12, 0, 20, 16]] };
  test('the starting pose is already on the sloping deck', () => {
    const car = createDriveMode(sceneFor(), crossing as any);
    expect(car.pose().y).toBeCloseTo(14, 5);
  });
  test('water only carries a floater above the road and a broken edge releases the car', () => {
    const map = {
      ...crossing,
      buildings: [[-0.09, 0, -0.09, 4, 0.09, 4, 0.09, 0, 0, 2]],
      railings: [[0, 1, 0, 0, 1, 4]],
    };
    const city = createCityCollision(map);
    const car = createDriveMode(sceneFor(), map, city);
    car.setFloat(() => 12);
    car.place(0.5, 2, 0);
    expect(car.pose().y).toBeCloseTo(14.2, 5);
    expect(car.motion().grounded).toBe(true);
    const broken = city.breakRails(-1, 2, 1.35, 12, 0);
    expect(broken).toHaveLength(1);
    car.place(0.5, 2, 0);
    expect(car.pose().y).toBeCloseTo(12 - FLOAT_DRAFT_M, 5);
    expect(car.motion().grounded).toBe(false);
    car.setFloat(null);
    car.place(0.5, 2, 0);
    expect(car.pose().y).toBeCloseTo(10.2, 5);
  });
  test('a placed car is at deck height before the first frame and stays there', () => {
    const scene = sceneFor();
    const index = createSurfaceIndex();
    index.addTile('road', [roadMesh(scene, 10.3)]);
    const car = createDriveMode(scene, crossing as any, undefined, undefined, index);
    car.place(0, 10, 0);
    const before = car.pose().y;
    car.setActive(true);
    car.update(1 / 60, 0, 0, false);
    expect([before, car.pose().y]).toEqual([15, 15]);
    car.place(10, 10, 0);
    expect(car.pose().y).toBeCloseTo(10.3 + SURFACE_CLEARANCE_M, 5);
  });
});
