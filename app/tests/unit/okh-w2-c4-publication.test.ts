import { expect, test } from 'bun:test';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { mergeOutdoorBatchesIncremental } from '../../src/render/outdoor-batches';
import { TileBudget } from '../../src/render/tile-budget';
import { createFixture, source } from './okh-w2-c4-staging.fixture';

const fixture = createFixture();

test('a disposed resident during prepare invalidates the swap', async () => {
  const { world, scene } = await fixture();
  const old = await world.loadChunk('a', 'far');
  const result = await world.loadCityChunk!('a', 'near', {
    budget: new TileBudget(scene),
    isCurrent: () => true,
    async prepare() {
      old!.meshes[0]!.dispose();
      return () => {};
    },
  });
  expect(result).toBe('superseded');
  expect(world.chunkVariants.get('a')).toBe('far');
  expect(scene.transformNodes).toHaveLength(2);
});

test('disposed final owners cannot replace the live variant', async () => {
  const { world, scene } = await fixture();
  const old = await world.loadChunk('a', 'far');
  const result = await world.loadCityChunk!('a', 'near', {
    budget: new TileBudget(scene),
    isCurrent: () => true,
    async prepare({ tile }) {
      tile.staticMeshes[0]!.dispose();
      return () => {};
    },
  });
  expect(result).toBe(false);
  expect(world.chunkMeshes.get('a')).toBe(old!.meshes);
  expect(scene.transformNodes).toHaveLength(2);
});

test('a final budget yield can supersede publication by demand, signal, revision or owner', async () => {
  const { world, scene } = await fixture();
  await world.loadChunk('a', 'far');
  const baseline = scene.materials.length;
  for (const reason of ['demand', 'signal', 'revision', 'owner']) {
    let wanted = true,
      time = 0,
      published = false;
    const controller = new AbortController();
    const budget = new TileBudget(scene, () => 4, {
      now: () => time,
      nextFrame: async () => {
        if (reason === 'demand') wanted = false;
        if (reason === 'signal') controller.abort();
        if (reason === 'revision')
          (await world.stageCityRevision!(source, new Set(), controller.signal)).commit();
        if (reason === 'owner') world.registerChunkMeshes('a', world.chunkMeshes.get('a')!);
      },
    });
    const result = await world.loadCityChunk!('a', 'near', {
      budget,
      signal: controller.signal,
      isCurrent: () => wanted,
      async prepare({ tile, intended, remember }) {
        for (const mesh of tile.staticMeshes) {
          mesh.material = new StandardMaterial('converted', scene);
          remember(mesh.material);
        }
        await mergeOutdoorBatchesIncremental(scene, tile, budget, intended);
        budget.charge(null, () => (time += 5));
        return () => {
          published = true;
        };
      },
    });
    expect(result).toBe('superseded');
    expect(published).toBe(false);
    expect(world.chunkVariants.get('a')).toBe('far');
    expect(scene.transformNodes).toHaveLength(2);
    expect(scene.materials.length).toBe(baseline);
    expect(scene.meshes).toHaveLength(8);
  }
});

for (const fault of ['empty', 'swap', 'remove'] as const) {
  test(`city handoff restores every owner after ${fault} failure and can retry`, async () => {
    const { world, scene } = await fixture();
    if (fault !== 'empty') await world.loadChunk('a', 'far');
    const old = world.chunkMeshes.get('a');
    const visible = old?.map(m => m.isVisible);
    const {
      staticMeshes,
      outdoorMeshes,
      pendingChunks,
      meshRevision,
      outdoorRevision,
      chunkVariants,
    } = world;
    const roots = [...scene.transformNodes];
    const materials = scene.materials.length;
    const events: string[] = [];
    let registered: typeof old;
    const register = world.registerChunkMeshes;
    world.registerChunkMeshes = (id, meshes) => {
      register(id, meshes);
      registered = world.chunkMeshes.get(id);
      events.push('register');
    };
    const restored = () =>
      world.staticMeshes === staticMeshes &&
      world.outdoorMeshes === outdoorMeshes &&
      world.pendingChunks === pendingChunks &&
      world.chunkMeshes.get('a') === old &&
      world.chunkVariants === chunkVariants &&
      chunkVariants.get('a') === (old ? 'far' : undefined) &&
      world.meshRevision === meshRevision &&
      world.outdoorRevision === outdoorRevision &&
      (!old || old.every((m, i) => !m.isDisposed() && m.isVisible === visible![i]));
    const load = (fail: boolean) =>
      world.loadCityChunk!('a', 'near', {
        budget: new TileBudget(scene),
        isCurrent: () => true,
        async prepare({ tile }) {
          return () => {
            if (
              world.chunkVariants.get('a') === 'near' &&
              !world.pendingChunks.includes('a') &&
              tile.staticMeshes.every(m => world.staticMeshes.includes(m)) &&
              tile.outdoorMeshes.every(m => world.outdoorMeshes.includes(m)) &&
              (!old ||
                old.every(m => !m.isDisposed() && !m.isVisible && !world.staticMeshes.includes(m)))
            )
              events.push('install');
            if (fail && fault !== 'remove') throw Error('install');
          };
        },
        removeOld(meshes) {
          if (meshes === old && meshes.every(m => !m.isDisposed())) events.push('remove');
          if (fail) throw Error('remove');
        },
        rollback(previous, replacement) {
          if (
            previous === old &&
            replacement === registered &&
            restored() &&
            replacement.length === 4 &&
            replacement.every(
              m => !m.isDisposed() && !m.isVisible && !world.staticMeshes.includes(m),
            )
          )
            events.push('rollback');
          throw Error('recovery');
        },
      });
    for (let i = 0; i < 2; i++) {
      expect(await load(true)).toBe(false);
      expect(events.splice(0)).toEqual([
        'register',
        'install',
        ...(fault === 'remove' ? ['remove'] : []),
        'rollback',
      ]);
      expect(restored()).toBe(true);
      expect(scene.materials.length).toBe(materials);
      expect(scene.meshes.length).toBe(old ? 8 : 4);
      expect(staticMeshes).toHaveLength(scene.meshes.length);
      expect(outdoorMeshes).toHaveLength(scene.meshes.length);
      expect(scene.transformNodes.length).toBe(roots.length);
      expect(roots.every(r => !r.isDisposed() && scene.transformNodes.includes(r))).toBe(true);
    }
    expect(await load(false)).toBe(true);
    expect(await load(false)).toBe(true);
    expect(events).toEqual(['register', 'install', ...(old ? ['remove'] : [])]);
    expect(old?.every(m => m.isDisposed()) ?? true).toBe(true);
    expect(world.chunkVariants.get('a')).toBe('near');
    expect(world.unloadChunk('a')).toBe(true);
    expect(scene.transformNodes).toHaveLength(1);
    expect(scene.materials.length).toBe(materials - (old?.length ?? 0));
  });
}
