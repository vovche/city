import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { MeshoptDecoder as decoder } from 'meshoptimizer/decoder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import { Scene } from '@babylonjs/core/scene';
import '../../src/render/babylon-side-effects';
import { decodeMeshoptGlb } from '../../src/render/tile-decode';
import { loadCarLibrary } from '../../src/traffic/car-library';
import { applyClassicLook } from '../../src/render/classic-look';
import {
  CAR_MODEL_BYTE_BUDGET,
  CAR_MODEL_TRIANGLE_BUDGET,
  parseCarManifest,
  type CarModelSpec,
} from '../../src/traffic/car-catalog';

const CARS_DIR = resolve(import.meta.dirname, '../../public/assets/cars');
const CAR_LEVELS = 3;
const EXPECTED_IDS = [
  'vaz2107',
  'vaz2101',
  'vaz2104',
  'samara',
  'tavria',
  'nexia',
  'octavia',
  'bogdan',
  'gazelle',
  'jetta',
  'inster',
  'enyaq',
  'jimny',
  'microlino',
  'smart',
  'octavia-combi',
  'passat-b3',
  'police-duster',
  'police-corolla',
  'cabriolet',
];
/** Modelled in code by tools/cars/modern. */
const OWN_MODELS = new Set(EXPECTED_IDS.slice(9));
const AUTHORS: Record<string, string[]> = {
  vaz2107: ['Arkady Gribachev', 'prephonat'],
  vaz2101: ['Houdou'],
  vaz2104: ['sMoKi', 'vsevolod_smoki'],
  samara: ['Broniev'],
  tavria: ['01eksandr', 'SOSHA'],
  nexia: ['sMoKi'],
  octavia: ['tonielpro520'],
  bogdan: ['fubarfanat2'],
  gazelle: ['yakub', 'vyimer2008'],
};

function readManifest(): CarModelSpec[] {
  const raw = JSON.parse(readFileSync(resolve(CARS_DIR, 'manifest.json'), 'utf8')) as unknown;
  const models = parseCarManifest(raw);
  expect(models).not.toBeNull();
  return models!;
}

/** On its wheels at the origin with the nose at −z, where the bonnet is lower than the rear. */
function expectStandsFacingNorth(mesh: AbstractMesh): void {
  const { minimum, maximum } = mesh.getBoundingInfo();
  expect(Math.abs((minimum.x + maximum.x) / 2)).toBeLessThanOrEqual(0.3);
  expect(Math.abs((minimum.z + maximum.z) / 2)).toBeLessThanOrEqual(0.3);
  expect(Math.abs(minimum.y)).toBeLessThan(0.03);
  expect(maximum.y).toBeGreaterThan(1);
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind)!;
  const top = (from: number, to: number): number => {
    let highest = 0;
    for (let i = 0; i < positions.length; i += 3) {
      const along = (positions[i + 2]! - minimum.z) / (maximum.z - minimum.z);
      if (along >= from && along <= to) highest = Math.max(highest, positions[i + 1]!);
    }
    return highest;
  };
  expect(top(0, 0.04)).toBeLessThan(top(0.3, 0.7));
}

/** Minimal GLB JSON chunk reader (no textures decoded). */
function glbJson(file: string): Record<string, unknown> {
  const bytes = readFileSync(file);
  const jsonLength = bytes.readUInt32LE(12);
  return JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8')) as Record<
    string,
    unknown
  >;
}

describe('licensed car manifest and credits', () => {
  test('manifest lists every car and bus with matching hashes and budgets', () => {
    const models = readManifest();
    expect(models.map(m => m.id)).toEqual(EXPECTED_IDS);
    expect(
      models
        .filter(m => m.role === 'bus')
        .map(m => m.id)
        .sort(),
    ).toEqual(['bogdan', 'gazelle']);
    for (const model of models) {
      const file = resolve(CARS_DIR, model.file);
      expect(existsSync(file)).toBe(true);
      const bytes = readFileSync(file);
      expect(bytes.length).toBe(model.bytes);
      expect(bytes.length).toBeLessThanOrEqual(CAR_MODEL_BYTE_BUDGET);
      expect(model.triangles).toBeLessThanOrEqual(CAR_MODEL_TRIANGLE_BUDGET);
      const hash = new Bun.CryptoHasher('sha256').update(bytes).digest('hex');
      expect(hash).toBe(model.sha256);
      expect(model.credits).toContain(OWN_MODELS.has(model.id) ? 'Original model' : 'CC BY 4.0');
      const gltf = glbJson(file) as {
        meshes?: { primitives: { indices: number }[] }[];
        accessors: { count: number }[];
        materials?: unknown[];
        images?: { mimeType?: string }[];
        extensionsUsed?: string[];
      };
      // Levels of detail, finest first, each at most half of the one before it (or as good as).
      expect(gltf.meshes).toHaveLength(CAR_LEVELS);
      const triangles = gltf.meshes!.map(({ primitives }) => {
        expect(primitives).toHaveLength(1);
        return gltf.accessors[primitives[0]!.indices]!.count / 3;
      });
      expect(triangles[0]).toBe(model.triangles);
      expect(triangles[1]).toBeLessThanOrEqual(4500);
      expect(triangles[2]).toBeLessThanOrEqual(1500);
      expect(model.wheels).toBeDefined();
      expect(model.wheels!.front.z).toBeLessThan(model.wheels!.rear.z);
      expect(model.paint).toBeDefined();
      expect(gltf.materials).toHaveLength(1);
      expect(gltf.images).toHaveLength(1);
      expect(gltf.images![0]!.mimeType).toBe('image/webp');
      expect(gltf.extensionsUsed).toContain('EXT_texture_webp');
    }
  });

  test('credits file names every author, source URL, license and adaptation', () => {
    const text = readFileSync(resolve(CARS_DIR, 'CARS-CREDITS.txt'), 'utf8');
    expect(text).toContain('CC BY 4.0');
    expect(text).toContain('Creative Commons Attribution 4.0');
    expect(text).toContain('ГЕРОЙ 01');
    expect(text.toLowerCase()).toContain('no route numbers');
    for (const model of readManifest()) {
      expect(text).toContain(model.file);
      expect(text).toContain(model.name);
      for (const author of AUTHORS[model.id] ?? []) expect(text).toContain(author);
      if (!OWN_MODELS.has(model.id)) expect(model.credits).toContain('https://');
    }
    // Reference-project-only assets and branding must not be shipped with the cars.
    expect(text.toLowerCase()).not.toContain('khorta');
    expect(text.toLowerCase()).not.toContain('satellite');
  });
});

describe('shipped GLB library', () => {
  test('every manifest GLB loads with the default geometry path and one atlas material', async () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const models = readManifest();
      const library = await loadCarLibrary(scene, {
        baseUrl: '/assets/cars',
        fetchManifest: async () =>
          JSON.parse(readFileSync(resolve(CARS_DIR, 'manifest.json'), 'utf8')),
        onProblem: message => expect(message).toBe(''),
        importMesh: async url => {
          const file = resolve(CARS_DIR, url.split('/').pop()!);
          // Babylon's own meshopt path needs a page to load its decoder into.
          const glb = await decodeMeshoptGlb(new Uint8Array(readFileSync(file)).buffer, decoder);
          const result = await ImportMeshAsync(new Uint8Array(glb), scene, {
            pluginExtension: '.glb',
          });
          return result.meshes.filter(m => m.getTotalVertices() > 0) as never;
        },
      });
      expect(library.specs.map(s => s.id)).toEqual(models.map(m => m.id));
      const built = models.map(model => ({ model, mesh: library.createMesh(model.id, model.id)! }));
      applyClassicLook(scene, {
        reconfigure: (change: () => void) => change(),
        json: { source: { exporter: 'osm-okhtyrka' } },
      } as never);
      for (const { model, mesh } of built) {
        // The body plus four turning wheels.
        expect(mesh.getTotalIndices() / 3).toBeGreaterThan(model.triangles);
        expect(library.levels!(model.id)).toBe(CAR_LEVELS);
        expectStandsFacingNorth(mesh);
        const material = mesh.material as StandardMaterial;
        expect(material).toBeInstanceOf(StandardMaterial);
        expect(material.diffuseTexture).not.toBeNull();
        expect(
          material.diffuseColor.r + material.diffuseColor.g + material.diffuseColor.b,
        ).toBeGreaterThan(1.5);
        // The Microlino is the shortest of all.
        expect(mesh.getBoundingInfo().boundingBox.extendSize.z * 2).toBeGreaterThan(2.4);
      }
      library.dispose();
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
});
