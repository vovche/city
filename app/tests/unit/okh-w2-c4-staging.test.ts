import { expect, test } from 'bun:test';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { mergeOutdoorBatchesIncremental } from '../../src/render/outdoor-batches';
import { Scene } from '@babylonjs/core/scene';
import { didTileWorkThisFrame, TileBudget } from '../../src/render/tile-budget';
import { warmupMaterialsIncremental } from '../../src/render/warmup';
import { createFixture } from './okh-w2-c4-staging.fixture';

const fixture = createFixture();

test('a synchronous throw while starting an import releases the probe guard', async () => {
  const { scene } = await fixture();
  const budget = new TileBudget(scene);
  await expect(
    budget.trackImport(() => {
      expect(didTileWorkThisFrame(scene)).toBe(true);
      throw Error('launch failed');
    }),
  ).rejects.toThrow('launch failed');
  expect(didTileWorkThisFrame(scene)).toBe(false);
});

test('only active city imports hold probe work across frames, including overlapping failures', async () => {
  const { scene, world, holdImport } = await fixture();
  const other = new Scene(scene.getEngine());
  let frame = 0;
  scene.getFrameId = () => frame;
  const options = () => ({
    budget: new TileBudget(scene),
    isCurrent: () => true,
    prepare: async () => () => {},
  });
  const first = options();
  expect(didTileWorkThisFrame(scene)).toBe(false);
  const ordinary = holdImport();
  const resident = world.loadChunk('a', 'far');
  expect(didTileWorkThisFrame(scene)).toBe(false);
  ordinary.release();
  await resident;
  const skipped = world.loadCityChunk!('a', 'far', first);
  expect(didTileWorkThisFrame(scene)).toBe(false);
  expect(await skipped).toBe(true);

  const failed = holdImport();
  const failure = world.loadCityChunk!('a', 'near', first);
  expect(didTileWorkThisFrame(scene)).toBe(true);
  expect(didTileWorkThisFrame(other)).toBe(false);
  const pending = holdImport();
  const success = world.loadCityChunk!('a', 'near', options());
  frame++;
  failed.reject(Error('network'));
  expect(await failure).toBe(false);
  expect(didTileWorkThisFrame(scene)).toBe(true);
  pending.release();
  expect(await success).toBe(true);
  expect(didTileWorkThisFrame(scene)).toBe(true);
  frame++;
  expect(didTileWorkThisFrame(scene)).toBe(false);

  const stale = holdImport();
  const controller = new AbortController();
  const cancelled = world.loadCityChunk!('a', 'far', { ...options(), signal: controller.signal });
  controller.abort();
  stale.release();
  expect(await cancelled).toBe('superseded');
  frame++;
  expect(didTileWorkThisFrame(scene)).toBe(false);
});

test('geometry, merge and warmup stay private until synchronous handoff in both directions', async () => {
  const { scene, world } = await fixture();
  const variants = world.chunkVariants;
  const baseline = scene.materials.length;
  for (const variant of ['far', 'near', 'far'] as const) {
    const old = world.chunkMeshes.get('a');
    const resident = variants.get('a');
    const revision = world.meshRevision;
    let time = 0,
      frames = 0,
      ready = false,
      published = false,
      removed = false;
    const budget = new TileBudget(scene, () => 2, {
      now: () => time++,
      nextFrame: async () => {
        frames++;
        expect(world.chunkMeshes.get('a')).toBe(old);
        expect(variants.get('a')).toBe(resident);
        expect(world.meshRevision).toBe(revision);
        expect(world.pendingChunks.includes('a')).toBe(!old);
        expect(old?.some(m => m.isDisposed()) ?? false).toBe(false);
        expect(
          scene.meshes.filter(m => !world.staticMeshes.includes(m)).every(m => !m.isVisible),
        ).toBe(true);
      },
    });
    const result = await world.loadCityChunk!('a', variant, {
      budget,
      isCurrent: () => true,
      removeOld(meshes) {
        removed = meshes === old && meshes.every(m => !m.isDisposed());
      },
      async prepare({ tile, intended, id }) {
        expect(id).toBe('a');
        expect(frames).toBeGreaterThan(0);
        const [a, b, hidden, disabled] = tile.staticMeshes;
        expect(tile.staticMeshes.every(m => !m.isVisible && m.isWorldMatrixFrozen)).toBe(true);
        await mergeOutdoorBatchesIncremental(scene, tile, budget, intended);
        expect(a!.isDisposed() && b!.isDisposed()).toBe(true);
        expect(tile.staticMeshes).toHaveLength(3);
        await warmupMaterialsIncremental(scene, tile.staticMeshes, budget);
        ready = true;
        return () => {
          const owners = world.chunkMeshes.get('a')!;
          published =
            world.chunkVariants === variants &&
            variants.get('a') === variant &&
            owners.every(
              m =>
                world.staticMeshes.includes(m) &&
                world.outdoorMeshes.includes(m) &&
                !m.isDisposed(),
            ) &&
            owners.includes(hidden!) &&
            !hidden!.isVisible &&
            owners.includes(disabled!) &&
            !disabled!.isEnabled() &&
            owners.some(m => m.isEnabled() && m.isVisible);
        };
      },
    });
    expect(result).toBe(true);
    expect(ready && published).toBe(true);
    expect(removed).toBe(!!old);
    expect(old?.every(m => m.isDisposed()) ?? true).toBe(true);
    expect(scene.materials.length).toBe(baseline + 3);
  }
  world.unloadChunk('a');
  expect(scene.materials.length).toBe(baseline);
  expect(scene.transformNodes).toHaveLength(1);
});

test('city retries survive repeated imports and conversion failure, then publish just once', async () => {
  const { world, scene, fail } = await fixture();
  const budget = new TileBudget(scene);
  const old = await world.loadChunk('a', 'near');
  const baseline = scene.materials.length;
  let prepares = 0;
  const load = () =>
    world.loadCityChunk!('a', 'far', {
      budget,
      isCurrent: () => true,
      async prepare({ tile, intended, remember }) {
        prepares++;
        if (prepares === 1) {
          for (const mesh of tile.staticMeshes) {
            mesh.material = new StandardMaterial('converted', scene);
            remember(mesh.material);
          }
          await mergeOutdoorBatchesIncremental(scene, tile, budget, intended);
          throw Error('failed after merge');
        }
        return () => {
          if (prepares === 2) throw Error('decoration');
        };
      },
    });
  fail();
  for (let i = 0; i < 5; i++) {
    expect(await load()).toBe(false);
    expect(world.chunkMeshes.get('a')).toBe(old!.meshes);
    expect(old!.meshes.every(m => !m.isDisposed())).toBe(true);
    expect(scene.materials.length).toBe(baseline);
    expect(scene.transformNodes).toHaveLength(2);
  }
  expect(await load()).toBe(true);
  expect(await load()).toBe(true);
  expect(prepares).toBe(3);
  expect(scene.materials.length).toBe(baseline);
  expect(world.chunkVariants.get('a')).toBe('far');
  expect(old!.meshes.every(m => m.isDisposed())).toBe(true);
});

test('classification failure releases the import before any callback', async () => {
  const { world, scene } = await fixture(true);
  const before = scene.materials.length;
  const result = await world.loadCityChunk!('a', 'near', {
    budget: new TileBudget(scene),
    isCurrent: () => true,
    async prepare() {
      return () => {};
    },
  });
  expect(result).toBe(false);
  expect(scene.materials.length).toBe(before);
  expect(scene.transformNodes).toHaveLength(1);
  expect(scene.meshes).toHaveLength(4);
});

for (const cancel of [false, true]) {
  test(`exhausted staging yields before classification after import (${cancel ? 'abort' : 'resume'})`, async () => {
    // A malformed near mesh throws on classification, so reaching the frame proves it hasn't run.
    const { world, scene, holdImport } = await fixture(true);
    await world.loadChunk('a', 'far');
    const old = world.chunkMeshes.get('a')!;
    const visible = old.map(m => m.isVisible);
    const baseline = scene.materials.length;
    const controller = new AbortController();
    const pending = holdImport();
    let time = 0;
    let frames = 0;
    let resume!: () => void;
    const paused = new Promise<void>(resolve => {
      resume = resolve;
    });
    let notify!: () => void;
    const yielded = new Promise<void>(resolve => {
      notify = resolve;
    });
    const budget = new TileBudget(scene, () => 2, {
      now: () => (time += 2),
      nextFrame: () => {
        frames++;
        notify();
        return paused;
      },
    });
    const load = world.loadCityChunk!('a', 'near', {
      budget,
      signal: controller.signal,
      isCurrent: () => true,
      prepare: async () => () => {},
    });
    expect(frames).toBe(0);
    pending.release();
    await Promise.race([yielded, load]);
    expect(frames).toBe(1);
    const hidden = scene.meshes.filter(m => !world.staticMeshes.includes(m));
    expect(hidden).toHaveLength(4);
    expect(hidden.every(m => !m.isVisible && !m.isDisposed())).toBe(true);
    expect(world.chunkMeshes.get('a')).toBe(old);
    expect(old.map(m => m.isVisible)).toEqual(visible);
    if (cancel) controller.abort();
    resume();
    expect(await load).toBe(cancel ? 'superseded' : false);
    expect(hidden.every(m => m.isDisposed())).toBe(true);
    expect(world.chunkMeshes.get('a')).toBe(old);
    expect(world.chunkVariants.get('a')).toBe('far');
    expect(old.every((m, i) => !m.isDisposed() && m.isVisible === visible[i])).toBe(true);
    expect(scene.materials.length).toBe(baseline);
    expect(scene.transformNodes).toHaveLength(2);
  });
}
