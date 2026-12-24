import { planTileSurfaces, tileSurfaceBuffers } from '../../src/render/tile-surfaces';
import { describe, expect, test } from 'bun:test';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { decodeMeshoptGlb, usesMeshopt } from '../../src/render/tile-decode';
import {
  planTileBatches,
  preparedBatchBuffers,
  validPreparedBatches,
} from '../../src/render/tile-batches';
import { isBinaryTile, readBinaryTile } from '../../src/render/tile-binary';
import { repairTileBuffer } from '../../src/render/tile-repair-buffer';
import type { TileWorkerReply } from '../../src/render/tile-worker';
import { triangle, glbOf, tilePacket } from './tile-binary-fixture';
import { HttpError } from '../../src/app/world-cache';
import type { TileWorkerRequest } from '../../src/render/tile-worker';
import { createTileDecoder, type TileWorkerLike } from '../../src/render/tile-client';

describe('W3-IM worker client', () => {
  function fakeWorker(mode: 'echo' | 'error' | 'crash') {
    const worker: TileWorkerLike & { posted: number } = {
      posted: 0,
      onmessage: null,
      onerror: null,
      terminate() {},
      postMessage(message) {
        if (!('glb' in message)) throw Error('expected byte request');
        worker.posted++;
        queueMicrotask(() => {
          if (mode === 'crash') worker.onerror?.({});
          else if (mode === 'error')
            worker.onmessage?.({ data: { id: message.id, error: 'nope' } });
          else worker.onmessage?.({ data: { id: message.id, glb: message.glb } });
        });
      },
    };
    return worker;
  }

  test('resolves replies by id and reuses one worker', async () => {
    let spawned = 0;
    const worker = fakeWorker('echo');
    const decode = createTileDecoder(() => (spawned++, worker));
    const [a, b] = await Promise.all([decode(new ArrayBuffer(3)), decode(new ArrayBuffer(5))]);
    expect([a.byteLength, b.byteLength]).toEqual([3, 5]);
    expect(spawned).toBe(1);
    expect(worker.posted).toBe(2);
  });

  test('worker error and crash reject; a new worker is spawned after a crash', async () => {
    await expect(createTileDecoder(() => fakeWorker('error'))(new ArrayBuffer(1))).rejects.toThrow(
      'nope',
    );
    let spawned = 0;
    const decode = createTileDecoder(
      () => (spawned++, fakeWorker(spawned === 1 ? 'crash' : 'echo')),
    );
    await expect(decode(new ArrayBuffer(1))).rejects.toThrow('crashed');
    expect((await decode(new ArrayBuffer(2))).byteLength).toBe(2);
    expect(spawned).toBe(2);
  });
});

const url = '/world/7_3.glb?v=version';

function controlledWorker() {
  const posts: { message: TileWorkerRequest; transfer: Transferable[] }[] = [];
  const worker: TileWorkerLike & { terminated: boolean } = {
    onmessage: null,
    onerror: null,
    terminated: false,
    terminate() {
      worker.terminated = true;
    },
    postMessage(message, transfer) {
      posts.push({ message, transfer });
    },
  };
  return { worker, posts };
}

test('URL and binary requests share a worker and resolve in reverse order', async () => {
  const { worker, posts } = controlledWorker();
  let spawned = 0;
  const decode = createTileDecoder(() => (spawned++, worker));
  const source = decode.loadSource(url, 123);
  const glb = new ArrayBuffer(21);
  const binary = decode(glb, true);
  expect(spawned).toBe(1);
  const a = posts[0]!.message.id;
  const b = posts[1]!.message.id;
  expect(a).not.toBe(b);
  expect(posts[0]).toStrictEqual({ message: { id: a, url, bytes: 123 }, transfer: [] });
  expect(posts[1]).toStrictEqual({ message: { id: b, glb, binary: true }, transfer: [glb] });
  expect(posts[1]!.transfer[0]).toBe(glb);
  const packet = new ArrayBuffer(17);
  const decoded = new ArrayBuffer(52);
  worker.onmessage?.({ data: { id: b, glb: packet } });
  worker.onmessage?.({ data: { id: a, glb: decoded } });
  expect(await source).toBe(decoded);
  expect(await binary).toBe(packet);
});

test('malformed successes reject only their own request before caching prepared batches', async () => {
  const { worker, posts } = controlledWorker();
  const decode = createTileDecoder(() => worker);
  const pending = decode.loadSource(url, null, true);
  const prepared = { batches: [] };
  for (const payload of [{ prepared }, { glb: new Uint8Array(4), prepared }, {}]) {
    const source = decode.loadSource(url, null, true);
    const id = posts.at(-1)!.message.id;
    worker.onmessage!({ data: { id, ...payload } as TileWorkerReply });
    await expect(source).rejects.toThrow('ArrayBuffer');
  }
  const glb = tilePacket();
  worker.onmessage!({ data: { id: posts[0]!.message.id, glb, prepared } });
  expect(await pending).toBe(glb);
  expect(decode.takePrepared(glb)).toBe(prepared);
  expect(worker.terminated).toBe(false);
});

test('HTTP failures retain status and versioned URL without retry', async () => {
  const { worker, posts } = controlledWorker();
  const decode = createTileDecoder(() => worker);
  const source = decode.loadSource(url, null);
  const { id } = posts[0]!.message;
  worker.onmessage?.({ data: { id, error: 'missing', status: 404, url } });
  await expect(source).rejects.toBeInstanceOf(HttpError);
  await expect(source).rejects.toMatchObject({ status: 404, url });
  expect(posts).toHaveLength(1);
});

test('spawn and post failures reject only the affected source request', async () => {
  const { worker, posts } = controlledWorker();
  let attempts = 0;
  const decode = createTileDecoder(() => {
    if (++attempts === 1) throw Error('spawn failed');
    return worker;
  });
  await expect(decode.loadSource(url)).rejects.toThrow('spawn failed');
  const glb = new ArrayBuffer(1);
  const pending = decode(glb);
  worker.postMessage = () => {
    throw Error('post failed');
  };
  await expect(decode.loadSource(url)).rejects.toThrow('post failed');
  worker.onmessage?.({ data: { id: posts[0]!.message.id, glb } });
  expect(await pending).toBe(glb);
});

test('crash rejects both paths and stale errors cannot kill the replacement', async () => {
  const first = controlledWorker();
  const second = controlledWorker();
  let spawned = 0;
  const decode = createTileDecoder(() => (spawned++ === 0 ? first : second).worker);
  const source = decode.loadSource(url);
  const bytes = decode(new ArrayBuffer(1));
  const crash = first.worker.onerror!;
  crash({});
  await expect(source).rejects.toThrow('crashed');
  await expect(bytes).rejects.toThrow('crashed');
  expect(first.worker.terminated).toBe(true);
  const retry = decode.loadSource(url, null, true);
  expect(spawned).toBe(2);
  crash({});
  const glb = new ArrayBuffer(4);
  const id = second.posts[0]!.message.id;
  first.worker.onmessage?.({ data: { id, glb: new ArrayBuffer(1), prepared: { batches: [] } } });
  second.worker.onmessage?.({ data: { id, glb } });
  expect(await retry).toBe(glb);
});

async function compressed(variant: 'static' | 'rotated' | 'broken' = 'static') {
  await MeshoptEncoder.ready;
  const { json, bin } = triangle();
  if (variant === 'rotated') json.nodes![0]!.rotation = [0, 0, 0, 1];
  const encoded = MeshoptEncoder.encodeGltfBuffer(bin.subarray(0, 36), 3, 12, 'ATTRIBUTES');
  if (variant === 'broken') encoded[0] = 0;
  const body = new Uint8Array(bin.length + Math.ceil(encoded.length / 4) * 4);
  body.set(bin);
  body.set(encoded, bin.length);
  json.buffers![0]!.byteLength = body.length;
  json.extensionsUsed = ['EXT_meshopt_compression'];
  json.bufferViews![0]!.extensions = {
    EXT_meshopt_compression: {
      buffer: 0,
      byteOffset: bin.length,
      byteLength: encoded.length,
      count: 3,
      byteStride: 12,
      mode: 'ATTRIBUTES',
    },
  };
  return glbOf(json, body);
}

// Run the production handler with isolated worker globals and real transferable buffers.
async function workerBoundary(
  source: ArrayBuffer,
  cached = true,
  status = 200,
  plan = planTileBatches,
  transform = decodeMeshoptGlb,
  surfaces = planTileSurfaces,
) {
  const code = await Bun.file(new URL('../../src/render/tile-worker.ts', import.meta.url)).text();
  const scope = {
    onmessage: null as null | ((event: { data: TileWorkerRequest }) => Promise<void>),
  };
  const { worker, posts } = controlledWorker();
  const reads: unknown[] = [];
  const replies: TileWorkerReply[] = [];
  const context = {
    self: scope,
    HttpError,
    MeshoptDecoder,
    decodeMeshoptGlb: transform,
    readBinaryTile,
    repairTileBuffer,
    planTileBatches: plan,
    preparedBatchBuffers,
    planTileSurfaces: surfaces,
    tileSurfaceBuffers,
    isBinaryTile,
    resolveCachedBlob: async (...args: unknown[]) => {
      reads.push(args);
      return cached ? new Blob([source]) : null;
    },
    fetch: async (key: string) => {
      reads.push(key);
      return new Response(source, { status });
    },
    postMessage(reply: TileWorkerReply, transfer: Transferable[] = []) {
      if ('glb' in reply) {
        const expected = [reply.glb, ...preparedBatchBuffers(reply.prepared?.batches ?? [])];
        const surfaces = reply.prepared?.surfaces;
        if (surfaces) {
          for (const layer of [surfaces.ground, surfaces.water]) {
            if (!layer) continue;
            for (const view of Object.values(layer)) {
              if (ArrayBuffer.isView(view)) expected.push(view.buffer as ArrayBuffer);
            }
          }
        }
        expect(new Set(expected).size).toBe(expected.length);
        expect(transfer).toHaveLength(expected.length);
        expected.forEach(buffer => expect(transfer.includes(buffer)).toBe(true));
        if (!reply.prepared) expect(Object.keys(reply).sort()).toEqual(['glb', 'id']);
      } else expect(transfer).toHaveLength(0);
      const data = structuredClone(reply, { transfer });
      for (const buffer of transfer) {
        expect((buffer as ArrayBuffer).byteLength).toBe(0);
        // Even an empty overflow array must have left the worker.
        expect(() => new Uint8Array(buffer as ArrayBuffer)).toThrow(TypeError);
      }
      replies.push(data);
      worker.onmessage?.({ data });
    },
  };
  new Function(
    ...Object.keys(context),
    new Bun.Transpiler({ loader: 'ts' }).transformSync(code.replace(/^import .*$/gm, '')),
  )(...Object.values(context));
  const decode = createTileDecoder(() => worker);
  const load = async (bytes: number | null, binary = true, page = false) => {
    if (page) {
      const result = decode(source.slice(0), binary);
      const { message, transfer } = posts[0]!;
      await scope.onmessage!({ data: structuredClone(message, { transfer }) });
      expect(reads).toEqual([]);
      expect(replies).toHaveLength(1);
      expect(replies[0]).not.toHaveProperty('prepared');
      return result;
    }
    const result = decode.loadSource(url, bytes, binary);
    const post = posts[0]!;
    await scope.onmessage!({ data: post.message });
    expect(posts).toStrictEqual([{ message: { id: 1, url, bytes, binary }, transfer: [] }]);
    expect(reads).toStrictEqual(
      cached ? [[url, undefined, bytes]] : [[url, undefined, bytes], url],
    );
    expect(replies).toHaveLength(1);
    return result;
  };
  return Object.assign(load, { decode, replies });
}

test('binary URL loads retain intentional empty plans from cache or fetch', async () => {
  const source = await compressed();
  for (const cached of [true, false]) {
    const load = await workerBoundary(source, cached);
    expect(await load(cached ? source.byteLength : null)).toEqual(tilePacket());
    expect(load.replies[0]).toMatchObject({
      prepared: { batches: [], surfaces: { ground: null, water: null } },
    });
  }
});

test('binary URL loads keep decoded GLB for unsupported geometry and original on Meshopt failure', async () => {
  const rotated = await compressed('rotated');
  const decoded = await (await workerBoundary(rotated))(rotated.byteLength);
  expect(usesMeshopt(decoded)).toBe(false);
  expect(decoded).toEqual(await decodeMeshoptGlb(rotated, MeshoptDecoder));
  const broken = await compressed('broken');
  expect(await (await workerBoundary(broken))(broken.byteLength)).toEqual(broken);
});

for (const [field, offset] of [
  ['version', 4],
  ['declared length', 8],
] as const)
  test('matching HTTP size cannot override a bad GLB ' + field, async () => {
    const source = await compressed();
    new DataView(source).setUint32(offset, offset === 4 ? 1 : source.byteLength - 4, true);
    const load = await workerBoundary(source, false);
    expect(await load(source.byteLength)).toEqual(source);
    expect(await decodeMeshoptGlb(source, MeshoptDecoder)).toBe(source);
  });

test('only matching or absent byte counts allow URL conversion', async () => {
  const source = await compressed();
  const decoded = await decodeMeshoptGlb(source, MeshoptDecoder);
  for (const bytes of [0, -1, NaN, source.byteLength + 1, tilePacket().byteLength]) {
    expect(await (await workerBoundary(source))(bytes)).toEqual(decoded);
  }
  expect(await (await workerBoundary(source))(source.byteLength, false)).toEqual(decoded);
  await expect((await workerBoundary(tilePacket()))(1)).rejects.toThrow('GLB');
});

test('binary URL HTTP errors survive the worker boundary', async () => {
  const load = await workerBoundary(new ArrayBuffer(0), false, 404);
  await expect(load(1)).rejects.toMatchObject({ status: 404, url });
});

function compatibleSource() {
  const { json, bin } = triangle();
  for (const node of json.nodes!) {
    node.name = 'static/okhtyrka/lamp_frame';
    node.translation = [3, 0, 2];
  }
  json.materials = [{ name: 'lamp_frame', doubleSided: true, pbrMetallicRoughness: {} }];
  for (const mesh of json.meshes!) delete mesh.primitives[0]!.attributes.TEXCOORD_0;
  for (const i of [0, 1]) {
    Object.assign(json.accessors![i]!, { componentType: i ? 5120 : 5122, normalized: true });
    json.bufferViews![i]!.byteStride = i ? 4 : 8;
  }
  new Int16Array(bin.buffer, 0, 12).set([-32767, 0, 0, 0, 32767, 0, 0, 0, 0, 32767, 0, 0]);
  new Int8Array(bin.buffer, 36, 12).set([0, 0, 127, 0, 0, 0, 127, 0, 0, 0, 127, 0]);
  return glbOf(json, bin);
}

test('only binary URLs transfer final batches alongside the unchanged packet', async () => {
  const source = compatibleSource();
  const packet = await decodeMeshoptGlb(source, MeshoptDecoder, true);
  const load = await workerBoundary(source);
  const result = await load(source.byteLength);
  expect(result).toEqual(packet);
  const other = createTileDecoder(() => controlledWorker().worker);
  expect(other.takePrepared(result)).toBeUndefined();
  expect(load.decode.takePrepared(result.slice(0))).toBeUndefined();
  const prepared = load.decode.takePrepared(result);
  expect(prepared?.batches).toHaveLength(1);
  expect(validPreparedBatches(readBinaryTile(result), prepared?.batches)).toBe(true);
  expect(prepared?.batches).toEqual(planTileBatches(readBinaryTile(packet)));
  expect(load.decode.takePrepared(result)).toBeUndefined();
  expect(await (await workerBoundary(source))(null, true, true)).toEqual(packet);
  expect(await (await workerBoundary(source))(null, false)).toEqual(source);
});

test('failed planning and malformed packets retain the exact decoder output', async () => {
  const source = compatibleSource();
  const packet = await decodeMeshoptGlb(source, MeshoptDecoder, true);
  const fail = await workerBoundary(source, true, 200, () => {
    throw Error('planner');
  });
  expect(await fail(null)).toEqual(packet);
  expect(fail.replies[0]).not.toHaveProperty('prepared');
  const bad = packet.slice(0, 16);
  expect(isBinaryTile(bad)).toBe(true);
  expect(() => readBinaryTile(bad)).toThrow();
  const malformed = await workerBoundary(source, true, 200, planTileBatches, async () =>
    bad.slice(0),
  );
  expect(await malformed(null)).toEqual(bad);
  expect(malformed.replies[0]).not.toHaveProperty('prepared');
});

test('client ignores unsolicited preparation for stale, plain and page requests', async () => {
  const { worker, posts } = controlledWorker();
  const decode = createTileDecoder(() => worker);
  const requests = [
    decode.loadSource(url),
    decode(new ArrayBuffer(1), true),
    decode.loadSource(url, null, true),
  ];
  const prepared = { batches: [] };
  for (const i of [2, 1, 0]) {
    const id = posts[i]!.message.id;
    const glb = new ArrayBuffer(5);
    const data = { id, glb, prepared };
    worker.onmessage!({ data });
    expect(await requests[i]).toBe(glb);
    expect(decode.takePrepared(glb)).toBe(i === 2 ? prepared : undefined);
    worker.onmessage!({ data });
    expect(decode.takePrepared(glb)).toBeUndefined();
  }
});

test('binary URL transfers both surface grids without batches and plain paths skip planning', async () => {
  const { json, bin } = triangle();
  json.materials![0]!.name = 'road_concrete';
  json.nodes![0]!.name = 'water';
  new Float32Array(bin.buffer, 0, 9).set([-1, 0, 0, 1, 0, 0, 0, 0, 1]);
  const source = glbOf(json, bin);
  const load = await workerBoundary(source);
  const packet = await load(null);
  const prepared = load.decode.takePrepared(packet);
  expect(prepared?.batches).toEqual([]);
  expect(prepared?.surfaces?.ground?.triangles).toHaveLength(18);
  expect(prepared?.surfaces?.water?.triangles).toHaveLength(9);
  expect(prepared?.surfaces).toEqual(planTileSurfaces(readBinaryTile(packet), []));
  for (const page of [false, true]) {
    const plain = await workerBoundary(source);
    expect(await plain(null, page, page)).toEqual(page ? packet : source);
    expect(plain.replies[0]).not.toHaveProperty('prepared');
  }
});

test('surface grid failure preserves successful batches or sends the original packet alone', async () => {
  for (const source of [compatibleSource(), await compressed()]) {
    const packet = await decodeMeshoptGlb(source, MeshoptDecoder, true);
    let attempts = 0;
    const load = await workerBoundary(source, true, 200, planTileBatches, decodeMeshoptGlb, () => {
      attempts++;
      throw new RangeError('Nonfinite surface');
    });
    const result = await load(null);
    expect(result).toEqual(packet);
    expect(attempts).toBe(1);
    const batches = planTileBatches(readBinaryTile(packet));
    expect(load.decode.takePrepared(result)).toStrictEqual(
      batches.length ? { batches } : undefined,
    );
  }
});

test('overflow in world coordinates declines grids without losing the binary packet', async () => {
  const { json, bin } = triangle();
  json.nodes![0]!.name = 'water';
  json.nodes![0]!.scale = [3e38, 1, 1];
  new Float32Array(bin.buffer, 0, 9)[0] = -2;
  const source = glbOf(json, bin);
  const packet = await decodeMeshoptGlb(source, MeshoptDecoder, true);
  const parts = readBinaryTile(packet);
  expect(() => planTileSurfaces(parts, [])).toThrow(RangeError);
  const load = await workerBoundary(source);
  expect(await load(null)).toEqual(packet);
  expect(load.replies[0]).not.toHaveProperty('prepared');
});
