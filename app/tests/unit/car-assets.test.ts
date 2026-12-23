import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import { Scene } from '@babylonjs/core/scene';
import '@babylonjs/loaders/glTF/2.0';
import { loadCarLibrary } from '../../src/traffic/car-library';
import { applyClassicLook } from '../../src/render/classic-look';
import {
  CAR_MODEL_BYTE_BUDGET,
  CAR_MODEL_TRIANGLE_BUDGET,
  parseCarManifest,
  type CarModelSpec,
} from '../../src/traffic/car-catalog';

const CARS_DIR = resolve(import.meta.dirname, '../../public/assets/cars');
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
];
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
      expect(model.credits).toContain('CC BY 4.0');
      const gltf = glbJson(file) as {
        meshes?: { primitives?: unknown[] }[];
        materials?: unknown[];
        images?: { mimeType?: string }[];
        extensionsUsed?: string[];
      };
      expect(gltf.meshes).toHaveLength(1);
      expect(gltf.meshes![0]!.primitives).toHaveLength(1);
      expect(gltf.materials).toHaveLength(1);
      expect(gltf.images).toHaveLength(1);
      expect(gltf.images![0]!.mimeType).toBe('image/webp');
      expect(gltf.extensionsUsed).toContain('EXT_texture_webp');
    }
  });

  test('every model is centred in X/Z and faces -Z (front slice lower than rear)', () => {
    for (const model of readManifest()) {
      const file = resolve(CARS_DIR, model.file);
      const bytes = readFileSync(file);
      const jsonLength = bytes.readUInt32LE(12);
      const gltf = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8')) as {
        meshes: { primitives: { attributes: { POSITION: number }; indices: number }[] }[];
        accessors: {
          componentType: number;
          count: number;
          type: string;
          bufferView?: number;
          min?: number[];
          max?: number[];
        }[];
        bufferViews: { byteOffset?: number; byteLength: number; byteStride?: number }[];
      };
      const prim = gltf.meshes[0]!.primitives[0]!;
      const posAccIndex = prim.attributes.POSITION;
      const posAcc = gltf.accessors[posAccIndex]!;
      const [minX, minY, minZ] = posAcc.min!;
      const [maxX, maxY, maxZ] = posAcc.max!;
      // Pivot/centre: every model sits around the origin on X/Z and on the ground at Y=0.
      expect(Math.abs((minX! + maxX!) / 2)).toBeLessThanOrEqual(0.3);
      expect(Math.abs((minZ! + maxZ!) / 2)).toBeLessThanOrEqual(0.3);
      expect(Math.abs(minY!)).toBeLessThan(0.02);
      expect(maxY!).toBeGreaterThan(1);
      // Nominal forward is -Z: the front slice (hood/windshield) is lower than the rear slice.
      const binStart = 20 + jsonLength + 8;
      const view = gltf.bufferViews[posAcc.bufferView!]!;
      const offset = binStart + (view.byteOffset ?? 0);
      const stride = view.byteStride ?? 12;
      const pos = (i: number): [number, number, number] => {
        const at = offset + i * stride;
        return [bytes.readFloatLE(at), bytes.readFloatLE(at + 4), bytes.readFloatLE(at + 8)];
      };
      const idxView = gltf.bufferViews[gltf.accessors[prim.indices]!.bufferView!]!;
      const idxOffset = binStart + (idxView.byteOffset ?? 0);
      const idxComp = gltf.accessors[prim.indices]!.componentType;
      const idxCount = gltf.accessors[prim.indices]!.count;
      const idxAt = (i: number): number => {
        const at = idxOffset + i * (idxComp === 5123 ? 2 : 4);
        return idxComp === 5123 ? bytes.readUInt16LE(at) : bytes.readUInt32LE(at);
      };
      const L = maxZ! - minZ!;
      let frontArea = 0;
      let frontY = 0;
      let rearArea = 0;
      let rearY = 0;
      for (let t = 0; t < idxCount; t += 3) {
        const a = pos(idxAt(t));
        const b = pos(idxAt(t + 1));
        const c = pos(idxAt(t + 2));
        const abx = b[0] - a[0],
          aby = b[1] - a[1],
          abz = b[2] - a[2];
        const acx = c[0] - a[0],
          acy = c[1] - a[1],
          acz = c[2] - a[2];
        const nx = aby * acz - abz * acy;
        const ny = abz * acx - abx * acz;
        const nz = abx * acy - aby * acx;
        const area = 0.5 * Math.hypot(nx, ny, nz);
        const cz = (a[2] + b[2] + c[2]) / 3;
        const cy = (a[1] + b[1] + c[1]) / 3;
        if (cz < minZ! + 0.2 * L) {
          frontArea += area;
          frontY += cy * area;
        } else if (cz > maxZ! - 0.2 * L) {
          rearArea += area;
          rearY += cy * area;
        }
      }
      expect(frontArea).toBeGreaterThan(0);
      expect(rearArea).toBeGreaterThan(0);
      expect(frontY / frontArea).toBeLessThan(rearY / rearArea);
    }
  });

  test('credits file names every author, source URL, license and adaptation', () => {
    const text = readFileSync(resolve(CARS_DIR, 'CARS-CREDITS.txt'), 'utf8');
    expect(text).toContain('CC BY 4.0');
    expect(text).toContain('Creative Commons Attribution 4.0');
    expect(text).toContain('fictional Sumy-region plates');
    expect(text.toLowerCase()).toContain('no route numbers');
    for (const model of readManifest()) {
      expect(text).toContain(model.file);
      expect(text).toContain(model.name);
      for (const author of AUTHORS[model.id] ?? []) expect(text).toContain(author);
      expect(model.credits).toContain('https://');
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
        importMesh: async url => {
          const file = resolve(CARS_DIR, url.split('/').pop()!);
          const result = await ImportMeshAsync(new Uint8Array(readFileSync(file)), scene, {
            pluginExtension: '.glb',
          });
          const mesh = result.meshes.find(m => m.getTotalVertices() > 0)!;
          return mesh as never;
        },
      });
      expect(library.specs.map(s => s.id)).toEqual(models.map(m => m.id));
      const built = models.map(model => ({ model, mesh: library.createMesh(model.id, model.id)! }));
      applyClassicLook(scene, {
        reconfigure: (change: () => void) => change(),
        json: { source: { exporter: 'osm-okhtyrka' } },
      } as never);
      for (const { model, mesh } of built) {
        expect(mesh.getTotalIndices() / 3).toBe(model.triangles);
        const material = mesh.material as StandardMaterial;
        expect(material).toBeInstanceOf(StandardMaterial);
        expect(material.diffuseTexture).not.toBeNull();
        expect(
          material.diffuseColor.r + material.diffuseColor.g + material.diffuseColor.b,
        ).toBeGreaterThan(1.5);
        expect(mesh.getBoundingInfo().boundingBox.extendSize.z * 2).toBeGreaterThan(3.5);
      }
      library.dispose();
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
});
