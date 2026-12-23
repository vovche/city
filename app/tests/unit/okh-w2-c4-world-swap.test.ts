// OKH-W2-C4: near<->far swaps never leave a tile without a variant; the PBR originals that
// classic-look replaced are released once the tile is registered.
import { TileBudget } from '../../src/render/tile-budget';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { afterAll, describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import type { WorldJson } from '../../src/app/world-json';
import { applyClassicLook } from '../../src/render/classic-look';
import { loadWorld, type LoadedWorld, type WorldSource } from '../../src/render/world';

const engine = new NullEngine();
const scene = new Scene(engine);
new FreeCamera('cam', new Vector3(0, 0, -10), scene);
afterAll(() => {
  scene.dispose();
  engine.dispose();
});

const ATLAS = 'atlases/0e718a4df460350d.webp';
const MATERIALS_PER_TILE = 6;

interface Probe {
  /** variants present in the scene when each import started */
  during: (string | undefined)[];
  fail: boolean;
}

/** A tile with several PBR materials; `MATERIALS_PER_TILE - 1` of them share the atlas. */
function importer(world: () => LoadedWorld | null, probe: Probe) {
  let serial = 0;
  return (async (url: string) => {
    probe.during.push(world()?.chunkVariants.get('a'));
    if (probe.fail && url.includes('far')) throw new Error('boom');
    const meshes = [];
    const tag = `${url}#${serial++}`;
    for (let i = 0; i < MATERIALS_PER_TILE; i++) {
      const material = new PBRMaterial(`m_${tag}_${i}`, scene);
      if (i > 0) {
        const texture = new Texture(null, scene);
        texture.updateURL(`data:blob:x/${ATLAS}`);
        material.albedoTexture = texture;
      }
      const mesh = MeshBuilder.CreateBox(`static/outdoor/${tag}_${i}`, {}, scene);
      mesh.material = material;
      meshes.push(mesh);
    }
    return { meshes };
  }) as never;
}

const json = { spawn: { x: 0, z: 0 }, render: { chunks: [] } } as unknown as WorldJson;
const source: WorldSource = {
  glbUrl: '/t/first.glb',
  json,
  hash: null,
  chunks: [
    { id: 'a', glbUrl: '/t/a.glb', farUrl: '/t/a-far.glb', centre: [0, 0] },
    { id: 'b', glbUrl: '/t/b.glb', centre: [100, 0] },
  ],
};

/** What app.ts does for a streamed tile, minus warmup and batching. */
async function stream(world: LoadedWorld, id: string, variant: 'near' | 'far') {
  const before = new Set(world.staticMeshes);
  const added = await world.loadChunk(id, variant);
  if (!added) return false;
  applyClassicLook(scene, world);
  world.registerChunkMeshes(
    id,
    world.staticMeshes.filter(mesh => !before.has(mesh)),
  );
  return true;
}

const live = (): number => scene.meshes.filter(m => m.name.startsWith('static/outdoor/')).length;

describe('W2-C4 seamless near/far swap', () => {
  test('the old variant stays until the new one is in; a failed swap keeps it', async () => {
    const probe: Probe = { during: [], fail: false };
    let world: LoadedWorld | null = null;
    world = await loadWorld(
      scene,
      source,
      () => {},
      () => {},
      { importMeshes: importer(() => world, probe) },
    );
    expect(await stream(world, 'a', 'far')).toBe(true);
    expect(world.chunkVariants.get('a')).toBe('far');
    const farMeshes = [...world.chunkMeshes.get('a')!];

    // upgrade: the import itself runs while the far variant is still registered
    probe.during.length = 0;
    expect(await stream(world, 'a', 'near')).toBe(true);
    expect(probe.during).toEqual(['far']);
    expect(world.chunkVariants.get('a')).toBe('near');
    expect(farMeshes.every(m => m.isDisposed())).toBe(true);
    // never both, never neither: one tile worth of meshes plus the first tile
    expect(live()).toBe(2 * MATERIALS_PER_TILE);
    expect(world.chunkMeshes.get('a')).toHaveLength(MATERIALS_PER_TILE);

    // same variant again is a no-op; a failing downgrade leaves the near tile alone
    expect(await stream(world, 'a', 'near')).toBe(false);
    probe.fail = true;
    const nearMeshes = [...world.chunkMeshes.get('a')!];
    expect(await stream(world, 'a', 'far')).toBe(false);
    expect(world.chunkVariants.get('a')).toBe('near');
    expect(nearMeshes.every(m => !m.isDisposed())).toBe(true);
    expect(live()).toBe(2 * MATERIALS_PER_TILE);
  });
});

describe('W2-C4 unused originals are released', () => {
  test('after classic-look the PBR originals no mesh draws are disposed, shared textures stay', async () => {
    const probe: Probe = { during: [], fail: false };
    let world: LoadedWorld | null = null;
    world = await loadWorld(
      scene,
      source,
      () => {},
      () => {},
      { importMeshes: importer(() => world, probe) },
    );
    applyClassicLook(scene, world);
    const baseline = scene.materials.length;
    const before = new Set(scene.materials);
    const beforeMeshes = new Set(world.staticMeshes);
    await world.loadChunk('b');
    const imported = scene.materials.length - baseline;
    expect(imported).toBe(MATERIALS_PER_TILE);
    applyClassicLook(scene, world);
    // originals + classic twins before the sweep
    expect(scene.materials.length - baseline).toBe(2 * MATERIALS_PER_TILE);
    world.registerChunkMeshes(
      'b',
      world.staticMeshes.filter(mesh => !beforeMeshes.has(mesh)),
    );
    const fresh = scene.materials.filter(m => !before.has(m));
    expect(fresh).toHaveLength(MATERIALS_PER_TILE);
    expect(fresh.every(m => !(m instanceof PBRMaterial))).toBe(true);
    // the classic twins still have their (shared) atlas texture
    const textured = fresh.filter(m => (m as { diffuseTexture?: unknown }).diffuseTexture);
    expect(textured).toHaveLength(MATERIALS_PER_TILE - 1);
    const alive = new Set<unknown>(scene.textures);
    expect(
      textured.every(m => alive.has((m as unknown as { diffuseTexture: Texture }).diffuseTexture)),
    ).toBe(true);
  });
});

test('discarding a converted city tile preserves the resident shared atlas', async () => {
  const probe: Probe = { during: [], fail: false };
  const world = await loadWorld(
    scene,
    source,
    () => {},
    () => {},
    { importMeshes: importer(() => null, probe) },
  );
  const old = await world.loadChunk('a', 'near');
  const atlas = (old!.meshes[1]!.material as PBRMaterial).albedoTexture!;
  const before = scene.materials.length;
  let current = true;
  const result = await world.loadCityChunk!('a', 'far', {
    budget: new TileBudget(scene),
    isCurrent: () => current,
    async prepare({ tile, remember }) {
      for (const mesh of tile.staticMeshes) {
        const twin = new StandardMaterial('replacement', scene);
        twin.diffuseTexture = (mesh.material as PBRMaterial).albedoTexture;
        remember(twin);
        mesh.material = twin;
      }
      current = false;
      return () => {};
    },
  });
  expect(result).toBe('superseded');
  expect(scene.materials.length).toBe(before);
  expect(scene.textures.includes(atlas)).toBe(true);
  expect(world.chunkMeshes.get('a')).toBe(old!.meshes);
});
