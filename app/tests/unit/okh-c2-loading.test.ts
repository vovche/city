// OKH-C2: loading reliability (M15 compile timeout, M16 404 handling, M17 frozen copies, D36 manifest).
import { afterAll, afterEach, describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { Material } from '@babylonjs/core/Materials/material';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import type { WorldJson } from '../../src/app/world-json';
import { HttpError, resolveCachedAsset } from '../../src/app/world-cache';
import { resolveWorldSource } from '../../src/app/world-source';
import { applyClassicLook } from '../../src/render/classic-look';
import { warmupMaterials, warmupMaterialsIncremental } from '../../src/render/warmup';
import { loadWorld, type WorldSource } from '../../src/render/world';

const engine = new NullEngine();
const scene = new Scene(engine);
new FreeCamera('cam', new Vector3(0, 0, -10), scene);
afterAll(() => {
  scene.dispose();
  engine.dispose();
});

const originalFetch = globalThis.fetch;
const originalCaches = globalThis.caches;
afterEach(() => {
  globalThis.fetch = originalFetch;
  globalThis.caches = originalCaches;
});

/** Minimal in-memory Cache Storage so `resolveCachedAsset` takes its network path. */
function fakeCaches(): CacheStorage {
  const cache = {
    match: async () => undefined,
    put: async () => undefined,
    keys: async () => [],
    delete: async () => true,
  };
  return { open: async () => cache } as unknown as CacheStorage;
}

function stubMesh(material: unknown): AbstractMesh {
  return {
    material,
    isDisposed: () => false,
    isEnabled: () => true,
    isVerticesDataPresent: () => false,
    hasThinInstances: false,
    isVisible: true,
  } as unknown as AbstractMesh;
}

describe('M15 compile timeout', () => {
  const hanging = (id: number) => ({
    uniqueId: id,
    forceCompilationAsync: () => new Promise(() => {}),
  });
  const quick = (id: number) => ({ uniqueId: id, forceCompilationAsync: async () => {} });

  test('warmupMaterials moves on from a material that never compiles', async () => {
    const meshes = [stubMesh(hanging(1)), stubMesh(quick(2))];
    const started = performance.now();
    const count = await warmupMaterials(scene, meshes, 40);
    expect(count).toBe(2);
    expect(performance.now() - started).toBeLessThan(1000);
  });

  test('warmupMaterialsIncremental skips a hung compile and still compiles the rest', async () => {
    let compiled = 0;
    const counting = {
      uniqueId: 3,
      forceCompilationAsync: async () => {
        compiled++;
      },
    };
    const meshes = [stubMesh(hanging(1)), stubMesh(counting)];
    const count = await warmupMaterialsIncremental(scene, meshes, 4, async () => {}, 40);
    expect(count).toBe(2);
    expect(compiled).toBe(1);
  });

  test('a rejecting compile does not throw', async () => {
    const rejecting = { uniqueId: 4, forceCompilationAsync: () => Promise.reject(new Error('x')) };
    expect(await warmupMaterials(scene, [stubMesh(rejecting)], 40)).toBe(1);
  });
});

describe('M16 missing tiles', () => {
  test('a 404 is requested once and surfaces as HttpError, not a second direct request', async () => {
    globalThis.caches = fakeCaches();
    let calls = 0;
    globalThis.fetch = (async () => {
      calls++;
      return new Response('nope', { status: 404 });
    }) as unknown as typeof fetch;
    const error = await resolveCachedAsset('/okhtyrka/missing.glb').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpError);
    expect((error as HttpError).status).toBe(404);
    expect(calls).toBe(1);
  });

  const json = {
    spawn: { x: 0, z: 0 },

    render: { chunks: [] },
  } as unknown as WorldJson;
  const chunk = (id: string, x: number) => ({
    id,
    glbUrl: `/t/${id}.glb`,
    centre: [x, 0] as const,
  });
  const source = (): WorldSource => ({
    glbUrl: '/t/first.glb',
    json,
    hash: null,
    chunks: [chunk('a', 10), chunk('b', 500)],
  });

  /** Importer that fails per URL with the given status (or generic error), counting calls. */
  function importer(failing: Record<string, number | 'net'>, calls: string[]) {
    return (async (url: string) => {
      calls.push(url);
      const how = failing[url];
      if (how === 'net') throw new Error('network down');
      if (how !== undefined) throw Object.assign(new Error(`status: ${how}`), { status: how });
      return { meshes: [MeshBuilder.CreateBox('m', {}, scene)] };
    }) as never;
  }

  test('a 4xx tile is requested once, reported once, and never retried', async () => {
    const calls: string[] = [];
    const problems: string[] = [];
    const world = await loadWorld(
      scene,
      source(),
      () => {},
      m => problems.push(m),
      {
        importMeshes: importer({ '/t/a.glb': 404 }, calls),
      },
    );
    expect(await world.loadChunk('a')).toBeNull();
    expect(await world.loadChunk('a')).toBeNull();
    expect(await world.loadChunk('a')).toBeNull();
    expect(calls.filter(u => u === '/t/a.glb')).toHaveLength(1);
    expect(problems).toHaveLength(1);
    expect(world.pendingChunks).not.toContain('a');
  });

  test('a flaky tile fails fast (no sleep inside loadChunk) and is skipped after two calls', async () => {
    const calls: string[] = [];
    const problems: string[] = [];
    const world = await loadWorld(
      scene,
      source(),
      () => {},
      m => problems.push(m),
      {
        importMeshes: importer({ '/t/a.glb': 'net' }, calls),
      },
    );
    const started = performance.now();
    expect(await world.loadChunk('a')).toBeNull();
    expect(performance.now() - started).toBeLessThan(500);
    expect(world.pendingChunks).toContain('a');
    expect(problems).toHaveLength(0);
    expect(await world.loadChunk('a')).toBeNull();
    expect(problems).toHaveLength(1);
    expect(await world.loadChunk('a')).toBeNull();
    expect(calls.filter(u => u === '/t/a.glb')).toHaveLength(2);
  });
});

describe('D36 missing chunks.json', () => {
  test('okhtyrka without a manifest is an error, not a 255 MB world.glb fetch', async () => {
    globalThis.caches = undefined as never;
    const urls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      urls.push(url);
      if (url.includes('world.json')) return new Response('{"spawn":{"x":0,"z":0}}');
      return new Response('', { status: 404 });
    }) as unknown as typeof fetch;
    await expect(resolveWorldSource()).rejects.toThrow('chunks.json');
    expect(urls.some(u => u.includes('world.glb'))).toBe(false);
  });
});

describe('M17 frozen classic copies', () => {
  test('every material drawn by the city is frozen after loading and the classic look', async () => {
    const world = await loadWorld(
      scene,
      {
        glbUrl: '/t/first.glb',
        json: { spawn: { x: 0, z: 0 }, render: {} } as unknown as WorldJson,
        hash: null,
      },
      () => {},
      () => {},
      {
        importMeshes: (async () => {
          const meshes = [0, 1, 2].map(i => {
            const mesh = MeshBuilder.CreateBox(`static/outdoor/${i}`, {}, scene);
            const pbr = new PBRMaterial(`pbr${i}`, scene);
            pbr.albedoColor = new Color3(0.5, 0.5, 0.5);
            mesh.material = pbr;
            return mesh;
          });
          return { meshes };
        }) as never,
      },
    );
    applyClassicLook(scene, world);
    const bound = new Set<Material>();
    for (const mesh of world.staticMeshes) {
      const material = mesh.material!;
      expect(material.isFrozen).toBe(false);
      material.onBindObservable.addOnce(() => bound.add(material));
    }
    // A cold NullEngine still has to load its shaders before a render can bind the copies.
    await scene.whenReadyAsync();
    scene.render();
    scene.render();
    scene.render();
    const drawn = new Set<Material>();
    for (const mesh of world.staticMeshes) if (mesh.material) drawn.add(mesh.material);
    expect(drawn.size).toBe(3);
    expect(bound).toEqual(drawn);
    const unfrozen = [...drawn].filter(m => !m.isFrozen).length;
    // Measured before the fix: 3 (the StandardMaterial copies were never in the freeze list).
    expect(unfrozen).toBe(0);
  });
});
