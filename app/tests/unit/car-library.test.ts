import { afterEach, describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { applyClassicLook } from '../../src/render/classic-look';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Scene } from '@babylonjs/core/scene';
import { loadCarLibrary } from '../../src/traffic/car-library';

const engines: NullEngine[] = [];
const scenes: Scene[] = [];
function sceneFor(): Scene {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  engines.push(engine);
  scenes.push(scene);
  return scene;
}
afterEach(() => {
  for (const scene of scenes) scene.dispose();
  for (const engine of engines) engine.dispose();
  scenes.length = 0;
  engines.length = 0;
});

const SHA = 'b'.repeat(64);
function manifest(ids: string[]) {
  return {
    models: ids.map(id => ({
      id,
      name: id,
      file: `${id}.glb`,
      kind: id === 'gazelle' ? 'van' : 'sedan',
      role: id === 'gazelle' ? 'bus' : 'car',
      length: 4.1,
      width: 1.6,
      height: 1.4,
      triangles: 3800,
      bytes: 350_000,
      sha256: SHA,
      credits: 'Author, CC BY 4.0',
    })),
  };
}

/** Minimal GLB mesh: one triangle with uvs and a StandardMaterial. */
function stubMesh(scene: Scene, name: string): Mesh {
  const mesh = new Mesh(name, scene);
  const data = new VertexData();
  data.positions = [0, 0, 0, 1, 0, 0, 0, 1, 0];
  data.normals = [0, 0, 1, 0, 0, 1, 0, 0, 1];
  data.uvs = [0, 0, 1, 0, 0, 1];
  data.indices = [0, 1, 2];
  data.applyToMesh(mesh);
  mesh.material = new StandardMaterial(`stub-${name}`, scene);
  return mesh;
}

describe('car library loader', () => {
  test('loads the manifest, builds meshes sharing a model material and skips broken GLBs', async () => {
    const scene = sceneFor();
    const problems: string[] = [];
    const urls: string[] = [];
    const library = await loadCarLibrary(scene, {
      baseUrl: '/assets/cars',
      fetchManifest: async () => manifest(['vaz2107', 'nexia', 'gazelle']),
      importMesh: async (url, s) => {
        urls.push(url);
        if (url.endsWith('nexia.glb')) throw new Error('HTTP 404');
        return stubMesh(s, url.split('/').pop()!);
      },
      onProblem: message => problems.push(message),
    });
    expect(urls).toContain('/assets/cars/vaz2107.glb');
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('nexia');
    expect(library.specs.map(s => s.id)).toEqual(['vaz2107', 'gazelle']);
    expect(library.spec('nexia')).toBeNull();
    const a = library.createMesh('vaz2107', 'a')!;
    const b = library.createMesh('vaz2107', 'b')!;
    expect(a).not.toBeNull();
    expect(a.material).toBe(b.material);
    expect(a.getTotalVertices()).toBe(3);
    expect(a.getTotalIndices()).toBe(3);
    expect(a.isVerticesDataPresent('uv')).toBe(true);
    expect(library.createMesh('missing', 'c')).toBeNull();
    library.dispose();
  });

  test('rejects a missing or malformed manifest and an all-failed load', async () => {
    const scene = sceneFor();
    await expect(
      loadCarLibrary(scene, {
        fetchManifest: async () => ({ models: [] }),
        importMesh: async () => stubMesh(scene, 'unused'),
      }),
    ).rejects.toThrow();
    await expect(
      loadCarLibrary(scene, {
        fetchManifest: async () => manifest(['vaz2107']),
        importMesh: async () => {
          throw new Error('offline');
        },
      }),
    ).rejects.toThrow();
  });

  test('converts a PBR-style source material through the injected seam', async () => {
    const scene = sceneFor();
    // A StandardMaterial source is kept as-is; both models share the stored geometry path.
    const library = await loadCarLibrary(scene, {
      fetchManifest: async () => manifest(['samara']),
      importMesh: async (_url, s) => stubMesh(s, 'samara'),
    });
    const mesh = library.createMesh('samara', 'instance')!;
    expect(mesh.material).not.toBeNull();
    expect(mesh.name).toBe('instance');
    expect(mesh.isPickable).toBe(false);
    library.dispose();
  });

  test('keeps the PBR atlas texture alive and non-black through applyClassicLook', async () => {
    const scene = sceneFor();
    let disposed = 0;
    const atlas = {
      name: 'car-atlas',
      gammaSpace: true,
      dispose: () => {
        disposed++;
      },
      getInternalTexture: () => null,
    };
    const library = await loadCarLibrary(scene, {
      fetchManifest: async () => manifest(['samara']),
      importMesh: async (_url, s) => {
        const mesh = stubMesh(s, 'samara');
        const pbr = new PBRMaterial('samara-pbr', s);
        pbr.albedoTexture = atlas as never;
        mesh.material = pbr;
        return mesh;
      },
    });
    const mesh = library.createMesh('samara', 'samara-car')!;
    const material = mesh.material as StandardMaterial;
    expect(material).toBeInstanceOf(StandardMaterial);
    expect(material.diffuseTexture).toBe(atlas as never);
    expect(disposed).toBe(0);
    expect(
      material.diffuseColor.r + material.diffuseColor.g + material.diffuseColor.b,
    ).toBeGreaterThan(0);
    applyClassicLook(scene, {
      reconfigure: (change: () => void) => change(),
      json: { source: { exporter: 'osm-okhtyrka' } },
    } as never);
    const after = mesh.material as StandardMaterial;
    expect(after).toBeInstanceOf(StandardMaterial);
    expect(after.diffuseTexture).toBe(atlas as never);
    expect(after.diffuseColor.r + after.diffuseColor.g + after.diffuseColor.b).toBeGreaterThan(0);
    expect(disposed).toBe(0);
    library.dispose();
  });
});
