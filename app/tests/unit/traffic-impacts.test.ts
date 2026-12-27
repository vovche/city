import { afterEach, describe, expect, test } from 'bun:test';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Scene } from '@babylonjs/core/scene';
import { hitsPerson, type MovingBody } from '../../src/drive/impact-geometry';
import type { CarModelSpec } from '../../src/traffic/car-catalog';
import type { CarLibrary } from '../../src/traffic/car-library';
import { createTraffic, type Traffic } from '../../src/traffic/traffic';

const engines: NullEngine[] = [];
afterEach(() => {
  for (const engine of engines.splice(0)) engine.dispose();
});

const spec: CarModelSpec = {
  id: 'vaz2107',
  name: 'vaz2107',
  file: 'vaz2107.glb',
  kind: 'sedan',
  role: 'car',
  length: 4.1,
  width: 1.6,
  height: 1.4,
  triangles: 1,
  bytes: 1,
  sha256: 'c'.repeat(64),
  credits: 'test',
};
const terrain = {
  x0: -5000,
  z0: -5000,
  cell: 10000,
  n: 1,
  heights: [
    [0, 0],
    [0, 0],
  ],
};
const roads = [
  [
    'primary',
    [
      [0, 0],
      [600, 0],
    ],
  ],
];
const camera = { x: 100, z: 0 };

function makeLibrary(scene: Scene): CarLibrary {
  return {
    specs: [spec],
    spec: () => spec,
    createMesh(_id, name) {
      const mesh = new Mesh(name, scene);
      const data = new VertexData();
      data.positions = [0, 0, 0, 1, 0, 0, 0, 1, 0];
      data.indices = [0, 1, 2];
      data.applyToMesh(mesh);
      return mesh;
    },
    dispose() {},
  };
}

async function makeTraffic(): Promise<Traffic> {
  const engine = new NullEngine();
  engines.push(engine);
  const scene = new Scene(engine);
  const traffic = createTraffic(scene, { terrain, roads }, { library: makeLibrary(scene) })!;
  for (let i = 0; i < 3; i++) await Promise.resolve();
  return traffic;
}

function bodies(traffic: Traffic): MovingBody[] {
  const list: MovingBody[] = [];
  traffic.forEachMovingCar(body => list.push(structuredClone(body)));
  return list;
}

test('during the observance traffic stops in place, with no stale impact or leap on release', async () => {
  const traffic = await makeTraffic();
  const eye = { x: 300, z: 0 };
  for (let i = 0; i < 20; i++) traffic.update(0.05, eye);
  const before = traffic.snapshot();
  expect(before.some(car => car.speed! > 0)).toBeTrue();
  for (let i = 0; i < 30; i++) traffic.update(0.05, eye, null, null, undefined, true);
  const after = traffic.snapshot();
  expect(after.map(({ x, z }) => [x, z])).toEqual(before.map(({ x, z }) => [x, z]));
  expect(after.every(car => car.speed === 0)).toBeTrue();
  expect(bodies(traffic)).toHaveLength(0);
  traffic.update(0.05, eye);
  expect(traffic.snapshot().some(car => car.speed! > 0)).toBeTrue();
  traffic.dispose();
});

test('every car near the camera is listed; the frustum alone decides which are drawn', async () => {
  const traffic = await makeTraffic();
  const scene = engines.at(-1)!.scenes[0]!;
  scene.useRightHandedSystem = true;
  const eye = new FreeCamera('eye', new Vector3(300, 2, 0), scene);
  const drawn = (): number => {
    scene.onBeforeActiveMeshesEvaluationObservable.notifyObservers(scene);
    return scene.meshes.reduce(
      (sum, mesh) =>
        sum +
        (/^(traffic|cars)\/.*(cars-|far-)/.test(mesh.name) && mesh.isEnabled()
          ? (mesh as Mesh).thinInstanceCount
          : 0),
      0,
    );
  };
  // Both looks are level; together they cover the street, each of them only a part of it.
  const look = (x: number): number => {
    eye.setTarget(new Vector3(x, 2, 0));
    eye.computeWorldMatrix();
    traffic.update(0, eye.position);
    return traffic.count();
  };
  const count = look(600);
  expect(count).toBeGreaterThan(10);
  // Without planes nothing is culled: all cars got as far as the renderer.
  expect(drawn()).toBe(count);
  scene.updateTransformMatrix();
  const east = drawn();
  look(0);
  scene.updateTransformMatrix();
  const west = drawn();
  expect(east).toBeGreaterThan(0);
  expect(west).toBeGreaterThan(0);
  expect(east).toBeLessThan(count);
  expect(west).toBeLessThan(count);
});

describe('moving traffic bodies', () => {
  test('sweeps every moving car with model dimensions', async () => {
    const traffic = await makeTraffic();
    traffic.update(0.05, camera);
    const list = bodies(traffic);
    expect(list).toHaveLength(48);
    for (const body of list) {
      expect([body.length, body.width, body.height]).toEqual([4.1, 1.6, 1.4]);
      expect(Math.hypot(body.to.x - body.from.x, body.to.z - body.from.z)).toBeGreaterThan(0.1);
    }
  });

  test('paused, culled and taken cars are absent', async () => {
    const traffic = await makeTraffic();
    traffic.update(0.05, camera);
    traffic.update(0, camera);
    expect(bodies(traffic)).toHaveLength(0);
    traffic.update(0.05, { x: 1e6, z: 0 });
    expect(bodies(traffic)).toHaveLength(0);
    traffic.take(0);
    expect(bodies(traffic)).toHaveLength(0);
    traffic.update(0.05, camera);
    expect(bodies(traffic)).toHaveLength(47);
  });

  test('first sweep after the car library resolves starts at the actual ground height', async () => {
    const engine = new NullEngine();
    engines.push(engine);
    const scene = new Scene(engine);
    let resolveLibrary!: (library: CarLibrary) => void;
    const library = new Promise<CarLibrary>(resolve => {
      resolveLibrary = resolve;
    });
    const highTerrain = {
      ...terrain,
      heights: [
        [100, 100],
        [100, 100],
      ],
    };
    const traffic = createTraffic(scene, { terrain: highTerrain, roads }, { library })!;
    // While the library is pending, cars activate and advance without a rendered pose.
    traffic.update(0.05, camera);
    const before = new Map(traffic.snapshot().map(car => [car.index, car.y]));
    resolveLibrary(makeLibrary(scene));
    for (let i = 0; i < 3; i++) await Promise.resolve();
    traffic.update(0.05, camera);
    const list = bodies(traffic);
    expect(list).toHaveLength(48);
    const cars = traffic.snapshot();
    for (const body of list) {
      expect(body.from.y).toBeGreaterThan(100);
      expect(body.from.y).toBeCloseTo(100.2, 5);
    }
    expect(before.get(0)).toBeCloseTo(100.2, 5);
    expect(cars[0]!.y).toBeCloseTo(100.2, 5);
  });

  test('disposed traffic reports no moving bodies, even before another update', async () => {
    const traffic = await makeTraffic();
    traffic.update(0.05, camera);
    expect(bodies(traffic).length).toBeGreaterThan(0);
    traffic.dispose();
    expect(bodies(traffic)).toHaveLength(0);
    traffic.update(0.05, camera);
    expect(bodies(traffic)).toHaveLength(0);
  });

  test('cars waiting for the walker are not moving bodies', async () => {
    const traffic = await makeTraffic();
    traffic.update(0.05, camera);
    // A car with enough road ahead for the walker to stand on it.
    const index = traffic.snapshot().findIndex(car => car.x > 100 && car.x < 500);
    const car = traffic.snapshot()[index]!;
    const forward = -Math.sin(car.yaw);
    const walker = { x: car.x + forward * 40, y: car.y, z: car.z };
    for (let i = 0; i < 900; i++) traffic.update(1 / 60, camera, walker);
    const stopped = traffic.snapshot()[index]!;
    traffic.update(1 / 60, camera, walker);
    expect(traffic.snapshot()[index]!.x).toBe(stopped.x);
    expect(
      bodies(traffic).some(body => Math.hypot(body.to.x - stopped.x, body.to.z - stopped.z) < 1e-6),
    ).toBe(false);
  });
});

describe('a walker struck by a moving car', () => {
  const FRAME_S = 0.1;

  async function strike(gapM: number) {
    const traffic = await makeTraffic();
    traffic.update(0.05, camera);
    const index = traffic.snapshot().findIndex(car => car.x > 150 && car.x < 450);
    const at = () => traffic.snapshot()[index]!;
    const car = at();
    const forward = -Math.sin(car.yaw);
    const walker = { x: car.x + forward * (spec.length / 2 + gapM), y: car.y, z: car.z };
    let reported = 0;
    const step = (person: typeof walker | null) => {
      traffic.update(FRAME_S, camera, person);
      // Only the struck car counts: others share this single test road.
      const struck = bodies(traffic).find(body => Math.abs(body.to.x - at().x) < 1e-6);
      if (struck && hitsPerson(struck, walker)) reported++;
    };
    /** Signed distance from the car centre to the walker along its heading. */
    const ahead = () => (walker.x - at().x) * forward;
    return { traffic, at, walker, forward, step, ahead, hits: () => reported };
  }

  test('is reported once, then the car rests at contact until the walker leaves', async () => {
    const hit = await strike(3);
    for (let i = 0; i < 10; i++) hit.step(hit.walker);
    expect(hit.hits()).toBe(1);
    // Nose stops at the person instead of running their length.
    expect(hit.ahead()).toBeGreaterThan(spec.length / 2 + 0.25);
    const held = hit.at().x;
    for (let i = 0; i < 80; i++) hit.step(hit.walker);
    expect(hit.at().x).toBe(held);
    expect(hit.hits()).toBe(1);
    hit.walker.z += 3;
    for (let i = 0; i < 10; i++) hit.step(hit.walker);
    expect((hit.at().x - held) * hit.forward).toBeGreaterThan(0.5);
  });

  test('keeps still while the walker is just inside the footprint', async () => {
    const hit = await strike(3);
    for (let i = 0; i < 10; i++) hit.step(hit.walker);
    const held = hit.at().x;
    hit.walker.x = held + hit.forward * (spec.length / 2 - 0.5);
    for (let i = 0; i < 30; i++) hit.step(hit.walker);
    expect(hit.at().x).toBe(held);
  });

  test('releases when the walker disappears', async () => {
    const hit = await strike(3);
    for (let i = 0; i < 10; i++) hit.step(hit.walker);
    const held = hit.at().x;
    for (let i = 0; i < 10; i++) hit.step(null);
    expect((hit.at().x - held) * hit.forward).toBeGreaterThan(0.5);
  });

  test('a car stopped in time is not restarted by a walker edging up to its nose', async () => {
    const hit = await strike(30);
    for (let i = 0; i < 100; i++) hit.step(hit.walker);
    const held = hit.at().x;
    for (const gap of [1, 0.4, 0.1, -0.3]) {
      hit.walker.x = held + hit.forward * (spec.length / 2 + gap);
      for (let i = 0; i < 20; i++) hit.step(hit.walker);
    }
    expect(hit.at().x).toBe(held);
    expect(hit.hits()).toBe(0);
  });
});
