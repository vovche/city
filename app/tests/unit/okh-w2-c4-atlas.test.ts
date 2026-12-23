import { afterEach, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { createCityHeroPrepare } from '../../src/app/city-tile';
import { applyClassicLook } from '../../src/render/classic-look';
import { TileBudget } from '../../src/render/tile-budget';
import { loadWorld } from '../../src/render/world';
import { source } from './okh-w2-c4-staging.fixture';

const tile = '/okhtyrka/okhtyrka-4_3.glb';
let engine: NullEngine;
afterEach(() => engine.dispose());

async function fixture(glbUrl = tile) {
  engine = new NullEngine();
  const scene = new Scene(engine);
  function createTile() {
    const texture = new Texture(null, scene);
    texture.url = 'atlases/0e718a4df460350d.webp';
    const road = new PBRMaterial('road_major', scene);
    const wall = new PBRMaterial('wall', scene);
    const meshes = [road, wall].map(material => {
      const mesh = new Mesh('static/outdoor/' + material.name, scene);
      material.albedoTexture = texture;
      mesh.material = material;
      return mesh;
    });
    return { meshes, texture, road, wall };
  }
  const imports: ReturnType<typeof createTile>[] = [];
  let now = 0;
  let grouped = false;
  let classified = false;
  const world = await loadWorld(
    scene,
    {
      ...source,
      json: { ...source.json, source: { ...source.json.source, exporter: 'osm-okhtyrka@0.1' } },
      glbUrl: tile,
      spawnChunkId: 'a',
      chunks: [{ id: 'a', glbUrl, farUrl: glbUrl.replace('.glb', '-far.glb'), centre: [0, 0] }],
    },
    () => {},
    () => {},
    {
      decodeTile: null,
      importMeshes: (async () => {
        const next = createTile();
        imports.push(next);
        if (imports.length === 2) {
          const mesh = next.meshes[0]!;
          const name = mesh.name;
          Object.defineProperty(mesh, 'name', {
            configurable: true,
            get() {
              classified = true;
              return name;
            },
          });
          next.texture.onDisposeObservable.add(() => {
            now += 6;
            grouped = [next.road, next.wall].every(m => m.albedoTexture === imports[0]!.texture);
          });
        }
        return { meshes: next.meshes };
      }) as never,
    },
  );
  const old = imports[0]!;
  expect(old.road.zOffset).toBe(-5);
  const resident = world.chunkMeshes.get('a');
  const revision = world.meshRevision;
  const frames: unknown[] = [];
  const controller = new AbortController();
  let prepared = false;
  async function swap(onFrame?: (frame: number) => void | Promise<void>, convert = false) {
    const budget = new TileBudget(scene, () => 4, {
      now: () => now,
      async nextFrame() {
        const next = imports[1]!;
        frames.push({
          hidden: next.meshes.every(m => !m.isVisible),
          resident:
            world.chunkMeshes.get('a') === resident &&
            world.meshRevision === revision &&
            world.chunkVariants.get('a') === 'near' &&
            old.meshes.every(m => m.isVisible && !m.isDisposed()),
          offset: next.road.zOffset,
          shared: next.road.albedoTexture === old.texture,
          classified,
          prepared,
        });
        await onFrame?.(frames.length);
      },
    });
    return world.loadCityChunk!('a', 'far', {
      budget,
      signal: controller.signal,
      isCurrent: () => true,
      async prepare({ tile, remember }) {
        if (convert) {
          applyClassicLook(scene, world, { meshes: tile.staticMeshes });
          for (const mesh of tile.staticMeshes) if (mesh.material) remember(mesh.material);
        }
        prepared = true;
        return () => {};
      },
    });
  }
  return {
    scene,
    world,
    old,
    resident,
    revision,
    frames,
    controller,
    swap,
    next: () => imports[1]!,
    grouped: () => grouped,
  };
}

for (const prefix of ['', '/__bell-dev/bake/preview']) {
  test('hidden atlas pass spends a frame before classification ' + prefix, async () => {
    const f = await fixture(prefix + tile);
    expect(await f.swap()).toBe(true);
    const pending = { hidden: true, resident: true, classified: false, prepared: false };
    expect(f.frames).toEqual([
      { ...pending, offset: 0, shared: false },
      { ...pending, offset: -5, shared: true },
    ]);
    expect(f.grouped()).toBe(true);
    expect(f.next().road.zOffsetUnits).toBe(-20);
    expect(f.next().wall.zOffset).toBe(0);
    expect(f.next().meshes.every(m => m.isVisible)).toBe(true);
    expect(f.world.chunkVariants.get('a')).toBe('far');
    expect(f.scene.textures).toContain(f.old.texture);
    expect(f.scene.textures).not.toContain(f.next().texture);
  });
}

for (const mode of ['abort', 'reject', 'abort after sharing']) {
  test('discard preserves resident atlas on ' + mode, async () => {
    const f = await fixture();
    const after = mode === 'abort after sharing';
    const result = await f.swap(frame => {
      if (mode === 'reject') throw Error('frame unavailable');
      if (frame === (after ? 2 : 1)) f.controller.abort();
    });
    expect(result).toBe(mode === 'reject' ? false : 'superseded');
    expect(f.next().road.zOffset).toBe(after ? -5 : 0);
    expect(f.grouped()).toBe(after);
    expect(f.next().meshes.every(m => m.isDisposed())).toBe(true);
    expect(f.scene.materials).not.toContain(f.next().wall);
    expect(f.scene.textures).not.toContain(f.next().texture);
    expect(f.scene.textures).toContain(f.old.texture);
    expect(f.old.road.albedoTexture).toBe(f.old.texture);
    expect(f.world.chunkMeshes.get('a')).toBe(f.resident);
    expect(f.world.meshRevision).toBe(f.revision);
    expect(f.old.meshes.every(m => m.isVisible && !m.isDisposed())).toBe(true);
  });
}

test('generic staged GLB keeps eager sharing', async () => {
  const f = await fixture('/other.glb');
  expect(await f.swap()).toBe(true);
  expect(f.frames).toEqual([]);
  expect(f.grouped()).toBe(true);
});

test('hero preparation leaves the hidden tile for atlas sharing and road depth correction', async () => {
  const f = await fixture();
  const hero = new Mesh('hero', f.scene);
  hero.isVisible = false;
  hero.material = new PBRMaterial('hero', f.scene);
  let warmed = false;
  const prepare = createCityHeroPrepare(f.scene, f.world, () => {
    if (hero.material instanceof StandardMaterial)
      hero.material.forceCompilationAsync = async mesh => {
        warmed = mesh === hero;
      };
    return 4;
  });
  let isolated = false;
  const result = await f.swap(async frame => {
    if (frame !== 1) return;
    await prepare([hero]);
    const next = f.next();
    isolated =
      next.meshes[0]!.material === next.road &&
      next.meshes[1]!.material === next.wall &&
      f.old.meshes[0]!.material === f.old.road &&
      f.old.meshes[1]!.material === f.old.wall &&
      f.old.road.albedoTexture === f.old.texture &&
      f.world.chunkMeshes.get('a') === f.resident;
  }, true);
  expect(result).toBe(true);
  expect(warmed).toBe(true);
  expect(hero.isVisible).toBe(false);
  expect(hero.material.isFrozen).toBe(false);
  hero.material.onBindObservable.notifyObservers(hero);
  f.scene.onAfterRenderObservable.notifyObservers(f.scene);
  expect(hero.material.isFrozen).toBe(true);
  const road = f.next().meshes[0]!.material as StandardMaterial;
  expect(road).toBeInstanceOf(StandardMaterial);
  expect(road.zOffset).toBe(-5);
  expect(road.zOffsetUnits).toBe(-20);
  expect(road.diffuseTexture === f.old.texture).toBe(true);
  expect(f.scene.textures).toContain(f.old.texture);
  expect(f.scene.textures).not.toContain(f.next().texture);
  expect(isolated).toBe(true);
});
