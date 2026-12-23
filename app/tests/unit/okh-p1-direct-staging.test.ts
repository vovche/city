import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import type { WorldJson } from '../../src/app/world-json';
import '../../src/render/babylon-side-effects';
import { preparedGroup } from '../../src/render/prepared-batch';
import { planTileBatches } from '../../src/render/tile-batches';
import { readBinaryTile } from '../../src/render/tile-binary';
import { makeTilePacket } from '../../src/render/tile-pack';
import { TileBudget } from '../../src/render/tile-budget';
import type { TileDecoder } from '../../src/render/tile-client';
import { planTileSurfaces, type PreparedTileSurfaces } from '../../src/render/tile-surfaces';
import { loadWorld, type CityTileOptions, type WorldSource } from '../../src/render/world';
import { glbOf, tilePacket, triangle } from './tile-binary-fixture';

const id = '5_5';
const spawn = '/okhtyrka/okhtyrka-4_5.glb?v=01';
const near = '/okhtyrka/okhtyrka-5_5.glb?v=01';
const far = '/okhtyrka/okhtyrka-5_5-far.glb?v=01';
const { json, bin } = triangle();
const glb = glbOf(json, bin);
const bytes = glb.byteLength;
const source: WorldSource = {
  glbUrl: spawn,
  hash: null,
  json: { spawn: { x: 0, z: 0 }, render: { chunks: [] } } as unknown as WorldJson,
  chunks: [{ id, glbUrl: near, glbBytes: bytes, farUrl: far, farBytes: bytes, centre: [100, 0] }],
};

function packedPacket() {
  const { json, bin } = triangle();
  json.materials = [{ name: 'lamp_frame', doubleSided: true, pbrMetallicRoughness: {} }];
  for (const [i, node] of json.nodes!.entries()) {
    node.name = 'static/okhtyrka/lamp_frame';
    node.translation = [2 + i, 0, 2];
    delete json.meshes![i]!.primitives[0]!.attributes.TEXCOORD_0;
    Object.assign(json.accessors![i]!, { componentType: i ? 5120 : 5122, normalized: true });
    json.bufferViews![i]!.byteStride = i ? 4 : 8;
  }
  new Int16Array(bin.buffer, 0, 12).set([-32767, 0, 0, 0, 32767, 0, 0, 0, 0, 32767, 0, 0]);
  new Int8Array(bin.buffer, 36, 12).set([0, 0, 127, 0, 0, 0, 127, 0, 0, 0, 127, 0]);
  const packet = makeTilePacket(json, bin.length)!;
  packet.body.set(bin);
  return packet.buffer;
}

function resources(scene: Scene) {
  return [scene.meshes, scene.materials, scene.geometries].map(items =>
    items.map(item => item.uniqueId).sort((a, b) => a - b),
  );
}

test('direct city swap discards a late packet, rolls back publication and retries', async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const fetch = globalThis.fetch;
  const caches = globalThis.caches;
  const requests: string[] = [];
  globalThis.caches = undefined as unknown as CacheStorage;
  globalThis.fetch = (async (url: string) => {
    requests.push(url);
    return new Response(glb);
  }) as unknown as typeof fetch;
  try {
    const jobs: unknown[][] = [];
    let release!: (packet: ArrayBuffer) => void;
    const delayed = new Promise<ArrayBuffer>(resolve => {
      release = resolve;
    });
    const decodeTile: TileDecoder = async buffer => buffer;
    decodeTile.loadSource = async (...args) => {
      jobs.push(args);
      return jobs.length === 2 ? delayed : tilePacket();
    };
    const taken: ArrayBuffer[] = [];
    const plans: PreparedTileSurfaces[] = [];
    decodeTile.takePrepared = buffer => {
      taken.push(buffer);
      const parts = readBinaryTile(buffer);
      const batches = planTileBatches(parts);
      const surfaces = planTileSurfaces(parts, batches);
      plans.push(surfaces);
      return { batches, surfaces };
    };
    let parses = 0;
    const world = await loadWorld(
      scene,
      source,
      () => {},
      () => {},
      {
        workerBinaryTiles: true,
        decodeTile,
        importMeshes: (async () => {
          parses++;
          return { meshes: [new Mesh('spawn', scene)] };
        }) as never,
      },
    );
    let time = 0;
    const budget = new TileBudget(scene, undefined, {
      now: () => time++,
      nextFrame: async () => {},
    });
    const received: (PreparedTileSurfaces | undefined)[] = [];
    const options: CityTileOptions = {
      budget,
      isCurrent: () => true,
      async prepare({ preparedSurfaces }) {
        received.push(preparedSurfaces);
        return () => {};
      },
    };
    expect(await world.loadCityChunk!(id, 'far', options)).toBe(true);
    expect(planTileBatches(readBinaryTile(taken[0]!))).toHaveLength(0);
    expect(received[0]).toBe(plans[0]!);
    const old = world.chunkMeshes.get(id)!;
    const names = ['__root__', 'wall-a', 'wall-b'];
    expect(old.map(m => m.name)).toEqual(names);
    const baseline = resources(scene);
    const revision = world.meshRevision;
    function checkOwner() {
      expect(world.chunkVariants.get(id)).toBe('far');
      expect(world.chunkMeshes.get(id)).toBe(old);
      expect(world.meshRevision).toBe(revision);
      expect(old.every(m => m.isVisible && !m.isDisposed() && world.staticMeshes.includes(m))).toBe(
        true,
      );
      expect(resources(scene)).toEqual(baseline);
    }

    const controller = new AbortController();
    let prepared = false;
    const pending = world.loadCityChunk!(id, 'near', {
      ...options,
      signal: controller.signal,
      async prepare() {
        prepared = true;
        return () => {};
      },
    });
    expect(jobs).toEqual([
      [far, bytes, true],
      [near, bytes, true],
    ]);
    controller.abort();
    checkOwner();
    const late = packedPacket();
    release(late);
    expect(await pending).toBe('superseded');
    expect(prepared).toBe(false);
    expect(taken[1]).toBe(late);
    checkOwner();

    let provisional = false;
    let restored = false;
    const failed = await world.loadCityChunk!(id, 'near', {
      ...options,
      async prepare({ tile }) {
        expect(tile.staticMeshes.every(m => !m.isVisible)).toBe(true);
        expect(old.every(m => m.isVisible)).toBe(true);
        return () => {
          provisional =
            world.chunkVariants.get(id) === 'near' &&
            old.every(m => !m.isVisible && !m.isDisposed()) &&
            tile.staticMeshes.every(m => m.isVisible && world.chunkMeshes.get(id)!.includes(m));
          throw Error('publication failed');
        };
      },
      rollback(previous) {
        restored = previous === old && world.chunkMeshes.get(id) === old;
      },
    });
    expect(failed).toBe(false);
    expect(provisional && restored).toBe(true);
    checkOwner();

    expect(await world.loadCityChunk!(id, 'near', options)).toBe(true);
    const replacement = world.chunkMeshes.get(id)!;
    expect(world.chunkVariants.get(id)).toBe('near');
    expect(replacement.map(m => m.name)).toEqual(names);
    expect(replacement.every(m => m.isVisible && !m.isDisposed())).toBe(true);
    expect(old.every(m => m.isDisposed() && !world.staticMeshes.includes(m))).toBe(true);
    expect(resources(scene).map(ids => ids.length)).toEqual(baseline.map(ids => ids.length));
    expect(jobs).toEqual([far, near, near, near].map(url => [url, bytes, true]));
    const packet = packedPacket();
    const batches = planTileBatches(readBinaryTile(packet));
    expect(batches).toHaveLength(1);
    decodeTile.loadSource = async () => packet;
    expect(await world.loadCityChunk!(id, 'far', options)).toBe(true);
    const grouped = world.chunkMeshes.get(id)!;
    expect(grouped).toHaveLength(2);
    expect(preparedGroup(grouped[1]!)).toBeDefined();
    expect(grouped[1]!.getIndices()).toEqual(batches[0]!.indices);
    expect(taken.slice(4)).toEqual([packet]);
    expect(requests).toEqual([spawn]);
    expect(parses).toBe(1);
    const planned = received.length;
    expect(received.at(-1)).toBe(plans.at(-1)!);

    // A recognizable BCT1 header with a broken directory forces fresh GLB recovery.
    const damaged = packet.slice(0);
    new Uint32Array(damaged)[2] = 0;
    decodeTile.loadSource = async () => damaged;
    decodeTile.takePrepared = () => ({ batches, surfaces: plans.at(-1)! });
    expect(await world.loadCityChunk!(id, 'near', options)).toBe(true);
    expect(parses).toBe(2);
    expect(requests).toEqual([spawn, near]);
    expect(received).toHaveLength(planned + 1);
    expect(received.at(-1)).toBeUndefined();
  } finally {
    globalThis.fetch = fetch;
    globalThis.caches = caches;
    scene.dispose();
    engine.dispose();
  }
});
