// CB-B5: a city revision re-imports resident tiles hidden and swaps them in one synchronous
// commit; failures, aborts, discards and stale revisions leave the old city untouched.
import { afterAll, describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import type { WorldJson } from '../../src/app/world-json';
import { loadWorld, type LoadedWorld, type WorldSource } from '../../src/render/world';

import { stageCityRevision } from '../../src/render/world-revision';
import { createSurfaceIndex } from '../../src/drive/surface-index';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';

const engine = new NullEngine();
const scene = new Scene(engine);
new FreeCamera('cam', new Vector3(0, 0, -10), scene);
afterAll(() => {
  scene.dispose();
  engine.dispose();
});

const ATLAS = 'atlases/0e718a4df460350d.webp';
const MESHES_PER_TILE = 3;

interface Importer {
  urls: string[];
  /** imports whose URL contains this text throw */
  failOn?: string;
  /** imports whose URL contains this text wait for `release()` */
  holdOn?: string;
  held?: Promise<void>;
  release?: () => void;
  started?: () => void;
}

/** Fake GLB import: boxes with PBR materials whose albedo is the shared atlas. */
function importer(state: Importer) {
  let serial = 0;
  return (async (url: string) => {
    state.urls.push(url);
    if (state.holdOn && url.includes(state.holdOn)) {
      state.started?.();
      await state.held;
    }
    if (state.failOn && url.includes(state.failOn)) throw new Error(`boom ${url}`);
    const tag = `${url}#${serial++}`;
    const meshes = [];
    for (let i = 0; i < MESHES_PER_TILE; i++) {
      const material = new PBRMaterial(`m_${tag}_${i}`, scene);
      const texture = new Texture(null, scene);
      texture.updateURL(`data:blob:x/${ATLAS}`);
      material.albedoTexture = texture;
      const mesh = MeshBuilder.CreateBox(`static/outdoor/${tag}_${i}`, {}, scene);
      mesh.material = material;
      meshes.push(mesh);
    }
    return { meshes };
  }) as never;
}

function pkg(version: string): WorldSource {
  const json = {
    version,
    spawn: { x: 0, z: 0 },

    render: { chunks: [] },
  } as unknown as WorldJson;
  return {
    glbUrl: `/${version}/first.glb`,
    json,
    hash: `hash-${version}`,
    chunks: [
      { id: 'a', glbUrl: `/${version}/a.glb`, farUrl: `/${version}/a-far.glb`, centre: [0, 0] },
      { id: 'b', glbUrl: `/${version}/b.glb`, centre: [100, 0] },
      { id: 'c', glbUrl: `/${version}/c.glb`, centre: [200, 0] },
    ],
  };
}

const V1 = pkg('v1');
const V2 = pkg('v2');

/** World on v1 with `a` resident far and `b` resident near. */
async function setup(state: Importer): Promise<LoadedWorld> {
  const world = await loadWorld(
    scene,
    V1,
    () => {},
    () => {},
    { importMeshes: importer(state) },
  );
  await world.loadChunk('a', 'far');
  await world.loadChunk('b', 'near');
  state.urls.length = 0;
  return world;
}

const alive = (meshes: readonly AbstractMesh[]): boolean =>
  meshes.every(mesh => !mesh.isDisposed() && mesh.isEnabled());
const gone = (meshes: readonly AbstractMesh[]): boolean => meshes.every(mesh => mesh.isDisposed());
const sharedAtlas = (): Texture | undefined =>
  scene.textures.find(t => (t as Texture).url?.endsWith(ATLAS)) as Texture | undefined;

describe('CB-B5 city revision commit', () => {
  test('releases the current import as well as earlier tiles on classification failure', async () => {
    const released: string[] = [];
    const staging = stageCityRevision(
      {
        variants: new Map([
          ['a', 'near'],
          ['b', 'near'],
        ]),
        epoch: () => 1,
        importTile: async chunk => ({
          roots: [],
          materials: [],
          meshes: [MeshBuilder.CreateBox(chunk.id, {}, scene)],
        }),
        classify: ({ meshes }) => {
          if (meshes[0]!.name === 'b') throw Error('invalid node');
          return { staticMeshes: meshes, outdoor: [] };
        },
        freeze: async () => {},
        release: ({ meshes }) => {
          for (const mesh of meshes) {
            released.push(mesh.name);
            mesh.dispose();
          }
        },
        apply: () => {
          throw Error('unexpected commit');
        },
      },
      V2,
      new Set(['a', 'b']),
      new AbortController().signal,
    );
    await expect(staging).rejects.toThrow('invalid node');
    expect(released.sort()).toEqual(['a', 'b']);
  });

  test('stages collision triangles before the old rendered ground is removed', () => {
    const index = createSurfaceIndex();
    const road = MeshBuilder.CreateGround('road', { width: 20, height: 20 }, scene);
    road.material = new StandardMaterial('road_major', scene);
    index.addTile('a', [road]);
    road.position.y = 2;
    const install = index.stageTile('a', [road]);
    expect(index.heightAt(0, 0)).toBeCloseTo(0);
    const bad = {
      material: road.material,
      getVerticesData() {
        throw Error('bad mesh');
      },
    } as unknown as AbstractMesh;
    expect(() => index.stageTile('a', [bad])).toThrow('bad mesh');
    expect(index.heightAt(0, 0)).toBeCloseTo(0);
    road.dispose();
    install();
    expect(index.heightAt(0, 0)).toBeCloseTo(2);
    index.stageTile('a', [])();
    expect(index.heightAt(0, 0)).toBeNull();
  });
  test('stages only resident tiles hidden, then swaps them and the package in one commit', async () => {
    const state: Importer = { urls: [] };
    const world = await setup(state);
    const oldA = [...world.chunkMeshes.get('a')!];
    const oldB = [...world.chunkMeshes.get('b')!];
    const light = new HemisphericLight('sun', new Vector3(0, 1, 0), scene);
    light.excludedMeshes.push(oldA[0]!);
    const meshRevision = world.meshRevision;

    const revision = await world.stageCityRevision!(
      V2,
      new Set(['a', 'c', 'nope']),
      new AbortController().signal,
    );
    // `c` is not resident and `nope` is unknown: only `a`, at its current far detail.
    expect(state.urls).toEqual(['/v2/a-far.glb']);
    expect(revision.changed.map(tile => tile.id)).toEqual(['a']);
    const staged = revision.changed[0]!.meshes;
    expect(staged).toHaveLength(MESHES_PER_TILE);
    expect(staged.every(mesh => !mesh.isEnabled())).toBe(true);
    // nothing of the world moved yet
    expect(world.chunkMeshes.get('a')).toEqual(oldA);
    expect(alive(oldA)).toBe(true);
    expect(world.json).toBe(V1.json);
    expect(world.hash).toBe('hash-v1');
    expect(world.meshRevision).toBe(meshRevision);
    expect(world.staticMeshes.some(mesh => staged.includes(mesh))).toBe(false);

    revision.commit();
    expect(gone(oldA)).toBe(true);
    expect(alive(staged)).toBe(true);
    expect(world.chunkMeshes.get('a')).toBe(staged);
    expect(world.chunkVariants.get('a')).toBe('far');
    expect(world.json).toBe(V2.json);
    expect(world.hash).toBe('hash-v2');
    expect(world.meshRevision).toBeGreaterThan(meshRevision);
    expect(light.excludedMeshes).toHaveLength(0);
    expect(staged.every(mesh => world.outdoorMeshes.includes(mesh))).toBe(true);
    // the untouched neighbour keeps its very meshes
    expect(world.chunkMeshes.get('b')).toEqual(oldB);
    expect(alive(oldB)).toBe(true);
    expect(sharedAtlas()).toBeDefined();
    light.dispose();

    // later streaming reads the new package, visible tiles or not
    await world.loadChunk('c', 'near');
    world.unloadChunk('b');
    await world.loadChunk('b', 'near');
    await world.loadChunk('a', 'near');
    expect(state.urls).toEqual(['/v2/a-far.glb', '/v2/c.glb', '/v2/b.glb', '/v2/a.glb']);
    expect(() => revision.commit()).toThrow();
  });
});

describe('CB-B5 city revision failures', () => {
  test('abort during an import disposes the staged tile and keeps v1', async () => {
    const state: Importer = { urls: [], holdOn: '/v2/a' };
    state.held = new Promise(resolve => (state.release = resolve));
    const started = new Promise<void>(resolve => (state.started = resolve));
    const world = await setup(state);
    const oldA = [...world.chunkMeshes.get('a')!];
    const before = new Set(scene.meshes);
    const controller = new AbortController();
    const staging = world.stageCityRevision!(V2, new Set(['a', 'b']), controller.signal);
    await started;
    controller.abort();
    state.release!();
    await expect(staging).rejects.toMatchObject({ name: 'AbortError' });
    expect(state.urls).toEqual(['/v2/a-far.glb']);
    expect(scene.meshes.filter(mesh => !before.has(mesh))).toHaveLength(0);
    expect(alive(oldA)).toBe(true);
    expect(world.json).toBe(V1.json);
    world.unloadChunk('b');
    await world.loadChunk('b', 'near');
    expect(state.urls.at(-1)).toBe('/v1/b.glb');
  });

  test('a failure in the middle releases what was staged; shared atlas and old tiles survive', async () => {
    const state: Importer = { urls: [], failOn: '/v2/b' };
    const world = await setup(state);
    const oldA = [...world.chunkMeshes.get('a')!];
    const oldB = [...world.chunkMeshes.get('b')!];
    const meshes = new Set(scene.meshes);
    const materials = new Set(scene.materials);
    const atlas = sharedAtlas();
    expect(atlas).toBeDefined();
    const staging = world.stageCityRevision!(V2, new Set(['a', 'b']), new AbortController().signal);
    await expect(staging).rejects.toThrow('boom /v2/b.glb');
    expect(state.urls).toEqual(['/v2/a-far.glb', '/v2/b.glb']);
    expect(scene.meshes.filter(mesh => !meshes.has(mesh))).toHaveLength(0);
    expect(scene.materials.filter(material => !materials.has(material))).toHaveLength(0);
    expect(scene.textures.includes(atlas!)).toBe(true);
    expect(alive(oldA) && alive(oldB)).toBe(true);
    expect(world.chunkMeshes.get('a')).toEqual(oldA);
    expect(world.json).toBe(V1.json);
    expect(world.hash).toBe('hash-v1');
  });

  test('discard and stale revisions dispose the staged tiles and never touch the world', async () => {
    const state: Importer = { urls: [] };
    const world = await setup(state);
    const oldA = [...world.chunkMeshes.get('a')!];
    const signal = new AbortController().signal;

    const dropped = await world.stageCityRevision!(V2, new Set(['a']), signal);
    dropped.discard();
    dropped.discard();
    expect(gone(dropped.changed[0]!.meshes)).toBe(true);
    expect(() => dropped.commit()).toThrow();
    expect(alive(oldA)).toBe(true);

    // a staged tile that was streamed out meanwhile makes the revision stale
    const unloaded = await world.stageCityRevision!(V2, new Set(['b']), signal);
    world.unloadChunk('b');
    expect(() => unloaded.commit()).toThrow('застаріла');
    expect(gone(unloaded.changed[0]!.meshes)).toBe(true);
    expect(world.json).toBe(V1.json);

    // of two revisions staged from the same state, only the first commit wins
    const first = await world.stageCityRevision!(V2, new Set(['a']), signal);
    const second = await world.stageCityRevision!(pkg('v3'), new Set(['a']), signal);
    first.commit();
    expect(() => second.commit()).toThrow('застаріла');
    expect(gone(second.changed[0]!.meshes)).toBe(true);
    expect(alive(first.changed[0]!.meshes)).toBe(true);
    expect(world.hash).toBe('hash-v2');
  });
});
