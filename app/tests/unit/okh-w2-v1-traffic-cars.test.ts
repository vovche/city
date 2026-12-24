import { afterEach, describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Scene } from '@babylonjs/core/scene';
import type { CarModelSpec } from '../../src/traffic/car-catalog';
import type { CarLibrary } from '../../src/traffic/car-library';
import { createTraffic } from '../../src/traffic/traffic';

const scenes: Scene[] = [];
const engines: NullEngine[] = [];
afterEach(() => {
  for (const scene of scenes) scene.dispose();
  for (const engine of engines) engine.dispose();
  scenes.length = 0;
  engines.length = 0;
});

function makeScene(): Scene {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  engines.push(engine);
  scenes.push(scene);
  return scene;
}

const SHA = 'c'.repeat(64);
const makeSpec = (
  id: string,
  role: CarModelSpec['role'],
  kind: CarModelSpec['kind'],
): CarModelSpec => ({
  id,
  name: id,
  file: `${id}.glb`,
  kind,
  role,
  length: 4.1,
  width: 1.6,
  height: 1.4,
  triangles: 3800,
  bytes: 300_000,
  sha256: SHA,
  credits: 'Author, CC BY 4.0',
});

const SPECS: CarModelSpec[] = [
  makeSpec('vaz2107', 'car', 'sedan'),
  makeSpec('samara', 'car', 'hatchback'),
  makeSpec('tavria', 'car', 'hatchback'),
  makeSpec('bogdan', 'bus', 'van'),
  makeSpec('gazelle', 'bus', 'van'),
];

function stubLibrary(scene: Scene, specs: readonly CarModelSpec[]): CarLibrary {
  const material = new StandardMaterial('cars/stub', scene);
  return {
    specs,
    spec: id => specs.find(spec => spec.id === id) ?? null,
    createMesh(id, name) {
      const found = specs.find(spec => spec.id === id);
      if (!found) return null;
      const mesh = new Mesh(name, scene);
      const data = new VertexData();
      data.positions = [0, 0, 0, 1, 0, 0, 0, 1, 0];
      data.normals = [0, 0, 1, 0, 0, 1, 0, 0, 1];
      data.uvs = [0, 0, 1, 0, 0, 1];
      data.indices = [0, 1, 2];
      data.applyToMesh(mesh);
      mesh.material = material;
      return mesh;
    },
    dispose() {
      material.dispose(true, true);
    },
  };
}

const terrain = {
  x0: -5000,
  z0: -5000,
  cell: 10000,
  n: 1,
  heights: [
    [10, 10],
    [10, 10],
  ],
};
const roads = [
  [
    'primary',
    [
      [0, 0],
      [300, 0],
    ],
  ],
  [
    'residential',
    [
      [0, 20],
      [300, 20],
    ],
  ],
];

async function settle(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe('W2-V1: licensed GLB traffic cars', () => {
  test('traffic templates are thin instances of the licensed models, never the old boxes', async () => {
    const scene = makeScene();
    const library = stubLibrary(scene, SPECS);
    const traffic = createTraffic(scene, { terrain, roads }, { library })!;
    await settle();
    const meshes = scene.meshes.filter(m => m.name.startsWith('traffic/')) as Mesh[];
    expect(meshes.length).toBeGreaterThan(0);
    const known = new Set(SPECS.map(spec => `traffic/cars-${spec.id}`));
    for (const mesh of meshes) {
      expect(known.has(mesh.name)).toBe(true);
      expect(mesh.material).toBe(scene.getMaterialByName('cars/stub'));
      const storage = (
        mesh as unknown as {
          _thinInstanceDataStorage: { matrixData: Float32Array | null };
        }
      )._thinInstanceDataStorage;
      expect(storage.matrixData).toBeDefined();
      expect(storage.matrixData!.length % 16).toBe(0);
    }
    traffic.update(0.05, { x: 100, z: 0 });
    expect(traffic.count()).toBe(48);
    // Buses ride primary roads and are not offered for boarding.
    const buses = traffic
      .snapshot()
      .filter(car => car.model === 'bogdan' || car.model === 'gazelle');
    expect(buses.length).toBe(2);
    const bus = buses[0]!;
    expect(traffic.nearest(bus.x, bus.z, 5)?.index).not.toBe(bus.index);
    traffic.dispose();
  });

  test('the traffic layer stays alive before the library resolves and picks models later', async () => {
    const scene = makeScene();
    const library = stubLibrary(scene, SPECS);
    const traffic = createTraffic(
      scene,
      { terrain, roads },
      { library: Promise.resolve(library) },
    )!;
    traffic.update(0.05, { x: 100, z: 0 });
    expect(traffic.count()).toBe(48);
    expect(traffic.snapshot()[0]!.model).toBe('');
    expect(scene.meshes.some(m => m.name.startsWith('traffic/'))).toBe(false);
    await settle();
    expect(scene.meshes.some(m => m.name.startsWith('traffic/'))).toBe(true);
    expect(traffic.snapshot().some(car => car.model !== '')).toBe(true);
    traffic.dispose();
  });

  test('a nearby car can be crashed by its index and shows the damage', async () => {
    const scene = makeScene();
    const options = { library: stubLibrary(scene, SPECS), capacity: 12, limit: 6 };
    const traffic = createTraffic(scene, { terrain, roads }, options)!;
    await settle();
    traffic.update(1 / 60, { x: 150, z: 0 });
    const seen: number[] = [];
    traffic.forEachNearbyCar(150, 0, 400, body => seen.push(body.index!));
    expect(seen.length).toBeGreaterThan(0);
    const index = seen[0]!;
    const pose = () => traffic.snapshot().find(car => car.index === index)!;
    const before = pose();
    traffic.crash(index, { vx: 6, vz: 0, spin: 1, damage: 0.7 });
    for (let i = 0; i < 120; i++) traffic.update(1 / 60, { x: 150, z: 0 });
    expect(pose().damage).toBe(0.7);
    expect(pose().x).toBeGreaterThan(before.x + 1);
    // Unknown and taken cars are ignored.
    traffic.crash(999, { vx: 1, vz: 0, spin: 0, damage: 1 });
    traffic.take(index);
    traffic.crash(index, { vx: 1, vz: 0, spin: 0, damage: 1 });
    expect(pose()).toBeUndefined();
    traffic.dispose();
  });
});
