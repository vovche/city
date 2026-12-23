import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Scene } from '@babylonjs/core/scene';
import type { WorldJson } from '../../src/app/world-json';
import { createCityTileLoader } from '../../src/app/city-tile';
import { createZpLook, type ZpLook } from '../../src/app/zp-look';
import { createSurfaceIndex } from '../../src/drive/surface-index';
import { createLighting } from '../../src/render/lighting';
import { loadWorld } from '../../src/render/world';

test('parked mask failure rolls back runtime trees and allows the same tile and tree to retry', async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const originalFetch = globalThis.fetch;
  let look: ZpLook | undefined;
  try {
    const world = await loadWorld(
      scene,
      {
        chunks: [{ id: 'a', centre: [0, 0], glbUrl: '/near.glb', farUrl: '/far.glb' }],
        glbUrl: '/spawn.glb',
        hash: null,
        json: {
          source: { exporter: 'osm-okhtyrka' },
          spawn: { x: 0, z: 0 },

          render: { chunks: [] },
        } as unknown as WorldJson,
      },
      () => {},
      () => {},
      {
        importMeshes: (async (url: string) => {
          const far = url.includes('far');
          const mesh = MeshBuilder.CreateBox(
            far ? 'static/outdoor/wall' : 'static/outdoor/region_tree_a',
            { width: 2, height: 5, depth: 2 },
            scene,
          );
          mesh.position.set(url.includes('near') ? 995 : 990, 2.5, 2);
          return { meshes: [mesh] };
        }) as never,
      },
    );
    const old = (await world.loadChunk('a', 'far'))!.meshes;
    const lighting = createLighting(scene);
    const zp = createZpLook({
      scene,
      lighting,
      enabled: true,
      quality: 'low',
      getWorld: () => world,
    });
    look = zp;
    globalThis.fetch = (async () => new Response(null, { status: 404 })) as unknown as typeof fetch;
    await zp.onWorldLoaded(world, null);
    globalThis.fetch = originalFetch;
    expect(zp.state()).toMatchObject({ mode: 'runtime', trees: 1 });
    let reject = true;
    const counts: number[] = [];
    const load = createCityTileLoader({
      scene,
      loaded: world,
      lighting,
      surfaceIndex: createSurfaceIndex(),
      warmupBudgetMs: () => 4,
      quality: () => 'low',
      shadowCasters: meshes => meshes,
      treesActive: () => zp.state().features.trees,
      onChunkMeshes: (meshes, id) => zp.onChunkMeshes(world, meshes, id),
      drive: () => ({
        waterField: null,
        parkedCars: null,
        parkedMask: {
          applyTile() {
            counts.push(zp.state().trees);
            if (reject) {
              reject = false;
              throw Error('mask after tree append');
            }
          },
        },
      }),
    });
    const publish = () => load('a', 'near', () => true);
    expect(await publish()).toBe(false);
    expect(counts[0]).toBe(2);
    expect(world.chunkMeshes.get('a')).toBe(old);
    expect(world.chunkVariants.get('a')).toBe('far');
    expect(old[0]!.isDisposed()).toBe(false);
    expect(old[0]!.isVisible).toBe(true);
    expect(zp.state().trees).toBe(1);
    expect(await publish()).toBe(true);
    expect(world.chunkVariants.get('a')).toBe('near');
    expect(old[0]!.isDisposed()).toBe(true);
    expect(zp.state().trees).toBe(2);
    expect(world.chunkMeshes.get('a')![0]!.isVisible).toBe(false);
  } finally {
    globalThis.fetch = originalFetch;
    look?.dispose();
    scene.dispose();
    engine.dispose();
  }
});
