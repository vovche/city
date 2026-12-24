import { afterEach, describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Scene } from '@babylonjs/core/scene';
import type { CarModelSpec } from '../../src/traffic/car-catalog';
import type { CarLibrary } from '../../src/traffic/car-library';
import { createParkedCars } from '../../src/drive/parked-cars';
import {
  PARKED_FAR_RADIUS_M,
  placeParkedCars,
  writeParkedMatrix,
} from '../../src/drive/parked-placement';
import { hideBakedParkedCars, isBakedParkedMesh } from '../../src/drive/parked-mask';

const SHA = 'd'.repeat(64);
const spec = (
  id: string,
  kind: CarModelSpec['kind'],
  length: number,
  width: number,
): CarModelSpec => ({
  id,
  name: id,
  file: `${id}.glb`,
  kind,
  role: 'car',
  length,
  width,
  height: 1.45,
  triangles: 3800,
  bytes: 300_000,
  sha256: SHA,
  credits: 'Author, CC BY 4.0',
});
const SPECS: CarModelSpec[] = [
  spec('vaz2107', 'sedan', 4.145, 1.5),
  spec('samara', 'hatchback', 4.006, 1.46),
  spec('tavria', 'hatchback', 3.709, 1.4),
  spec('octavia', 'sedan', 4.511, 1.7),
];

const engines: NullEngine[] = [];
const scenes: Scene[] = [];
afterEach(() => {
  for (const scene of scenes) scene.dispose();
  for (const engine of engines) engine.dispose();
  scenes.length = 0;
  engines.length = 0;
});
function sceneFor(): Scene {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  engines.push(engine);
  scenes.push(scene);
  return scene;
}

function stubLibrary(scene: Scene): CarLibrary {
  const material = new StandardMaterial('cars/stub', scene);
  return {
    specs: SPECS,
    spec: id => SPECS.find(s => s.id === id) ?? null,
    createMesh(id, name) {
      if (!SPECS.some(s => s.id === id)) return null;
      const mesh = new Mesh(name, scene);
      const data = new VertexData();
      data.positions = [0, 0, 0, 1, 0, 0, 0, 1, 0];
      data.normals = [0, 0, 1, 0, 0, 1, 0, 0, 1];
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

/** What the renderer does at the start of every frame. */
function showCars(scene: Scene): void {
  scene.onBeforeActiveMeshesEvaluationObservable.notifyObservers(scene);
}

describe('parked placement from drive.json rows', () => {
  test('maps footprint, yaw, ground height and model scale', () => {
    const heightAt = () => 12.5;
    // [cx, cz, tx, tz, length, width]; body points along +z (tx=0, tz=1) → nose at +z.
    const rows = [[10, 20, 0, 1, 4.52, 1.78]];
    const placements = placeParkedCars(rows, SPECS, heightAt);
    expect(placements).toHaveLength(1);
    const p = placements[0]!;
    expect(p.index).toBe(0);
    expect(p.x).toBe(10);
    expect(p.z).toBe(20);
    expect(p.y).toBeCloseTo(12.6, 5);
    expect(Math.cos(p.yaw)).toBeCloseTo(-1, 5);
    expect(Math.sin(p.yaw)).toBeCloseTo(0, 5);
    expect(p.spec.length * p.sz).toBeCloseTo(4.52, 4);
    expect(p.spec.width * p.sx).toBeCloseTo(1.78, 4);
  });

  test('invalid rows are skipped without shifting later indices', () => {
    const rows = [
      null,
      [1, 2, 0, 1, 4.2, 1.7],
      ['bad', 2, 0, 1, 4.2, 1.7],
      [3, 4, 1, 0, 3.92, 1.68],
    ] as unknown[];
    const placements = placeParkedCars(rows, SPECS, () => 0);
    expect(placements.map(p => p.index)).toEqual([1, 3]);
  });

  test('matrix puts the nose along +u, scales the model and stays level', () => {
    const placements = placeParkedCars([[5, 6, 1, 0, 4.2, 1.7]], SPECS, () => 3);
    const p = placements[0]!;
    const buffer = new Float32Array(16);
    writeParkedMatrix(buffer, 0, p);
    // Local nose (0, 0, −1) must point to +u = (1, 0, 0): −sin(yaw) = 1 → yaw = −π/2.
    expect(-Math.sin(p.yaw)).toBeCloseTo(1, 5);
    expect(Math.cos(p.yaw)).toBeCloseTo(0, 5);
    // Row-vector transform of local (0, 0, −1): x' = −m[8] + m[12], z' = −m[10] + m[14].
    expect(-buffer[8]! + buffer[12]!).toBeCloseTo(5 + p.sz, 4);
    expect(-buffer[10]! + buffer[14]!).toBeCloseTo(6, 4);
    expect(buffer[13]).toBeCloseTo(3.1, 5);
    // Level body: only yaw, footprint scale and translation, no pitch/roll (y row/column).
    for (const index of [1, 4, 6, 7, 9, 11] as const) expect(buffer[index]).toBe(0);
    expect(buffer[3]).toBe(0);
    expect(buffer[5]).toBeCloseTo(p.sy, 5);
    // Hidden slot is zero-scaled.
    writeParkedMatrix(buffer, 0, p, false);
    expect(buffer[0]).toBe(0);
    expect(buffer[5]).toBe(0);
    expect(buffer[10]).toBe(0);
    expect(buffer[15]).toBe(1);
  });
});

describe('parked car layer', () => {
  test('thin instances are culled by radius and hidden when taken', () => {
    const scene = sceneFor();
    const library = stubLibrary(scene);
    const cars = [
      [0, 0, 0, 1, 4.52, 1.78],
      [1000, 0, 0, 1, 3.92, 1.68],
    ];
    const layer = createParkedCars(scene, { cars }, library, { baseHeight: () => 0 });
    expect(layer.count()).toBe(2);
    layer.update({ x: 0, z: 0 });
    showCars(scene);
    expect(layer.visibleCount()).toBe(1);
    const meshes = scene.meshes.filter(m => m.name.startsWith('parked/'));
    expect(meshes.length).toBeGreaterThan(0);
    expect(meshes.some(m => m.isEnabled())).toBe(true);
    const model = layer.modelOf(0)!;
    expect(model.id).toBeTruthy();
    layer.markTaken(0);
    layer.update({ x: 0, z: 0 });
    expect(layer.visibleCount()).toBe(0);
    // Far camera: the other car (1000 m) stays out of the radius too.
    layer.update({ x: 1000, z: 0 });
    expect(layer.visibleCount()).toBe(1);
    layer.dispose();
  });

  test('far rows share one silhouette mesh, rows beyond the radius are not drawn', () => {
    const scene = sceneFor();
    const cars = [
      [0, 0, 0, 1, 4.52, 1.78],
      [150, 0, 0, 1, 4.52, 1.78],
      [PARKED_FAR_RADIUS_M + 50, 0, 0, 1, 4.52, 1.78],
    ];
    const layer = createParkedCars(scene, { cars }, stubLibrary(scene), { baseHeight: () => 0 });
    layer.update({ x: 0, z: 0 });
    showCars(scene);
    expect(layer.visibleCount()).toBe(2);
    const drawn = scene.meshes.filter(m => /^(parked|cars)\//.test(m.name) && m.isEnabled());
    const far = drawn.filter(m => m.name.startsWith('cars/far-')) as Mesh[];
    expect(far.map(m => m.thinInstanceCount)).toEqual([1]);
    expect(far[0]!.getTotalIndices()).toBeLessThan(700);
    expect(drawn.some(m => m.name.startsWith('parked/'))).toBe(true);
    layer.dispose();
    expect(scene.meshes.filter(m => /^(parked|cars)\//.test(m.name))).toHaveLength(0);
  });

  test('a shoved car is drawn at its new place with its damage', () => {
    const scene = sceneFor();
    const cars = [[5, 0, 0, 1, 4.52, 1.78]];
    const layer = createParkedCars(scene, { cars }, stubLibrary(scene), { baseHeight: () => 2 });
    layer.update({ x: 0, z: 0 });
    layer.shove(0, { x: 8, z: -3, yaw: 1 }, 0.5);
    layer.update({ x: 0, z: 0 });
    showCars(scene);
    const mesh = scene.meshes.find(m => m.name.startsWith('parked/') && m.isEnabled()) as Mesh;
    const matrix = mesh.thinInstanceGetWorldMatrices()[0]!.m;
    expect([matrix[12], matrix[14]]).toEqual([8, -3]);
    layer.dispose();
  });

  test('baked parked batches and part meshes are recognised and disabled', () => {
    const scene = sceneFor();
    const batch = new Mesh('static/okhtyrka/parked-parts', scene);
    const part = new Mesh('static/okhtyrka/car_red', scene);
    const body = new Mesh('static/okhtyrka/building', scene);
    expect(isBakedParkedMesh(batch)).toBe(true);
    expect(isBakedParkedMesh(part)).toBe(true);
    expect(isBakedParkedMesh(body)).toBe(false);
    expect(hideBakedParkedCars([batch, part, body])).toBe(2);
    expect(batch.isEnabled()).toBe(false);
    expect(part.isEnabled()).toBe(false);
    expect(body.isEnabled()).toBe(true);
  });
});
