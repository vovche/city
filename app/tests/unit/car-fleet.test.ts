import { afterEach, describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Scene } from '@babylonjs/core/scene';
import { createCarFleet } from '../../src/drive/car-fleet';
import type { CarModelSpec } from '../../src/traffic/car-catalog';
import type { CarLibrary } from '../../src/traffic/car-library';

const scenes: Scene[] = [];
const engines: NullEngine[] = [];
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

const SPEC: CarModelSpec = {
  id: 'nexia',
  name: 'Daewoo Nexia',
  file: 'nexia.glb',
  kind: 'sedan',
  role: 'car',
  length: 4.4,
  width: 1.66,
  height: 1.4,
  triangles: 3700,
  bytes: 270_000,
  sha256: 'e'.repeat(64),
  credits: 'CC BY 4.0',
};

function licensedLibrary(scene: Scene): CarLibrary {
  const material = new StandardMaterial('cars/nexia', scene);
  return {
    specs: [SPEC],
    spec: id => (id === 'nexia' ? SPEC : null),
    createMesh(id, name) {
      if (id !== 'nexia') return null;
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

describe('car fleet body choice', () => {
  test('the free hero car stays procedural, licensed choices use the GLB model', () => {
    const scene = sceneFor();
    const library = licensedLibrary(scene);
    const fleet = createCarFleet(scene, { library: () => library });
    const hero = fleet.createMesh('sedan', 3);
    expect(hero.getTotalVertices()).toBeGreaterThan(0);
    expect(hero.name.startsWith('hero-car/')).toBe(true);
    const licensed = fleet.createMesh('sedan', 2, 'nexia');
    expect(licensed.getTotalVertices()).toBe(3);
    expect(licensed.material).toBe(library.createMesh('nexia', 'probe')!.material);
  });

  test('a requested licensed model never falls back to a procedural box', () => {
    const scene = sceneFor();
    const fleet = createCarFleet(scene, { library: () => null });
    const missing = fleet.createMesh('sedan', 1, 'nexia');
    expect(missing.getTotalVertices()).toBe(0);
    expect(missing.name).toContain('missing-nexia');
  });
});
