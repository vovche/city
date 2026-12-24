import { planTileSurfaces, tileSurfaceBuffers } from '../../src/render/tile-surfaces';
import { preparedBatchBuffers } from '../../src/render/tile-batches';
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { isCompleteGlb } from '../../src/render/tile-decode';
import { glbOf, triangle, tilePacket } from './tile-binary-fixture';
import { TILE_MAGIC, isBinaryTile, readBinaryTile } from '../../src/render/tile-binary';
import type { Plugin } from 'vite';
import type { TileWorkerReply } from '../../src/render/tile-worker';
import { HttpError } from '../../src/app/world-cache';
import type { TileWorkerLike, createTileDecoder } from '../../src/render/tile-client';
import { cityTracePlugin } from '../../tools/city-frame-hooks';
import { createCityTrace } from '../../tools/city-frame-trace';

const ts = new Bun.Transpiler({ loader: 'ts' });
const url = '/world/a.glb?v=123';
const origin = 'https://game.test';
const timing = {
  name: origin + url,
  startTime: 2,
  fetchStart: 3,
  responseStart: 0,
  responseEnd: 9,
  duration: 7,
  initiatorType: 'fetch',
  responseStatus: 200,
  transferSize: 0,
  encodedBodySize: 4,
  decodedBodySize: 5,
};

test('worker requests survive stop for the report and reset before the next lap', () => {
  const trace = createCityTrace();
  trace.workerResources.push(timing);
  trace.start();
  expect(trace.workerResources).toEqual([]);
  trace.workerResources.push(timing);
  trace.stop();
  expect(trace.workerResources).toEqual([timing]);
  trace.start();
  expect(trace.workerResources).toEqual([]);
  trace.stop();
});

function workerPlugin(page: Plugin) {
  const config = page.config as () => { worker: { plugins(): Plugin[] } };
  return config().worker.plugins()[0]!;
}

function transform(plugin: Plugin, name: string, change = (s: string) => s) {
  const path = new URL('../../src/render/' + name + '.ts', import.meta.url);
  const hook = plugin.transform as (source: string, path: string) => string;
  return hook(change(readFileSync(path, 'utf8')), path.pathname);
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((accept, fail) => {
    resolve = accept;
    reject = fail;
  });
  return { promise, resolve, reject };
}

function harness(timeOrigin = 1100, clocks?: { page: number[]; worker: number[] }) {
  const transfers: number[] = [];
  const page = cityTracePlugin();
  const source = transform(workerPlugin(page), 'tile-worker');
  const client = transform(page, 'tile-client');
  const world = transform(page, 'world-import');
  const bench = createCityTrace();
  bench.start();
  const { workerResources, events } = bench;
  const entries: (typeof timing)[] = [];

  const scope = {
    location: { href: origin + '/assets/worker.js' },
    onmessage: null as Function | null,
  };
  const worker: TileWorkerLike = {
    onmessage: null,
    onerror: null,
    terminate() {},
    postMessage(data, transfer) {
      void scope.onmessage!({ data: structuredClone(data, { transfer }) });
    },
  };
  const settings = {
    cache: async (_url: string): Promise<Blob | null> => null,
    decode: async (_glb: ArrayBuffer) => new ArrayBuffer(10),
    status: 200,
    surfaces: () => planTileSurfaces([], []),
  };
  // Advance both clocks in call order, with the worker 100 ms ahead.
  let tick = 0;
  const context = {
    self: scope,
    isBinaryTile,
    readBinaryTile: () => [],
    repairTileBuffer: (glb: ArrayBuffer) => glb,
    planTileBatches: () => {
      const attributes = new ArrayBuffer(40);
      return [
        {
          positions: new Float32Array(attributes, 0, 3),
          normals: new Float32Array(attributes, 12, 3),
          colors: new Float32Array(attributes, 24, 4),
          indices: new Uint32Array(3),
        },
      ];
    },
    preparedBatchBuffers,
    tileSurfaceBuffers,
    planTileSurfaces: () => settings.surfaces(),
    performance: {
      timeOrigin,
      now: () => (clocks ? clocks.worker.shift()! : ++tick + 100),
      getEntriesByType: (type: string) => (type === 'resource' ? entries.slice() : []),
      clearResourceTimings: () => {
        entries.length = 0;
      },
    },
    postMessage(data: unknown, transfer: Transferable[] = []) {
      transfers.push(transfer.length);
      const reply = structuredClone(data, { transfer });
      worker.onmessage!({ data: reply as TileWorkerReply });
    },
    HttpError,
    MeshoptDecoder: {},
    resolveCachedBlob: (name: string) => settings.cache(name),
    fetch: async (name: string) => {
      entries.push({ ...timing, name: origin + name, responseStatus: settings.status });
      return new Response('hello', { status: settings.status });
    },
    decodeMeshoptGlb: (bytes: ArrayBuffer) => settings.decode(bytes),
  };
  new Function(...Object.keys(context), ts.transformSync(source.replace(/^import .*$/gm, '')))(
    ...Object.values(context),
  );
  const decode: ReturnType<typeof createTileDecoder> = new Function(
    'bench',
    'performance',
    'HttpError',
    ts.transformSync(
      client.slice(client.indexOf('function createTileDecoder'), client.indexOf('let shared:')) +
        '\nreturn createTileDecoder;',
    ),
  )(
    bench,
    { timeOrigin: 1000 },
    HttpError,
  )(() => worker);
  const modelSource = new Function(
    'bench',
    'HttpError',
    'resolveCachedBlob',
    'isCompleteGlb',
    'performance',
    ts.transformSync(
      world.slice(
        world.indexOf('async function modelSource'),
        world.indexOf('function applyOverlayDepth'),
      ) + '\nreturn modelSource;',
    ),
  )(bench, HttpError, async () => new Blob(['page']), isCompleteGlb, {
    now: () => (clocks ? clocks.page.shift()! : ++tick),
  });
  const load = (binary = false, bytes = 5) =>
    modelSource(url, bytes, () => {}, decode, binary, true, bench.begin(url, 'near'), {});
  return { transfers, load, decode, settings, events, entries, workerResources };
}

test('worker clock rounding shifts both spans together at either page boundary', async () => {
  for (const [start, correction] of [
    [99.8, 0.2],
    [102.1, -0.1],
    [101, 0],
  ] as const) {
    const h = harness(1100, { page: [200, 210], worker: [start, start + 3, start + 4, start + 8] });
    expect((await h.load()).source.byteLength).toBe(10);
    const [, parent, receive, transform, decoded] = h.events;
    expect(receive?.name).toBe('workerReceive');
    expect(transform?.name).toBe('workerTransform');
    expect(receive!.start).toBeGreaterThanOrEqual(parent!.start);
    expect(transform!.end!).toBeLessThanOrEqual(parent!.end!);
    expect(receive!.end! - receive!.start).toBe(3);
    expect(transform!.start - receive!.end!).toBe(1);
    expect(transform!.end! - transform!.start).toBe(4);
    expect(decoded).toMatchObject({
      name: 'decoded',
      rawBytes: 5,
      replyBytes: 10,
      preparedBytes: 0,
      preparedBatches: 0,
    });
    expect(decoded!.workerCorrectionMs ?? 0).toBeCloseTo(correction, 10);
    expect(h.transfers).toEqual([0, 1]);
  }
});

test('rejected worker clocks explain missing spans and retain reply sizes', async () => {
  for (const [worker, reason] of [
    [[99.79, 102, 104, 108], 'skew'],
    [[101, 102, 104, 110.21], 'skew'],
    [[99.9, 102, 104, 110], 'tooLong'],
    [[101, 104, 103, 108], 'nonmonotone'],
    [[101, NaN, 104, 108], 'nonfinite'],
  ] as const) {
    const h = harness(1100, { page: [200, 210], worker: [...worker] });
    h.settings.decode = async () => {
      throw Error('meshopt');
    };
    expect((await h.load()).source.byteLength).toBe(5);
    expect(h.events.map(e => e.name)).toEqual([
      'request',
      'workerSource',
      'decodeFallback',
      'fallbackReason',
    ]);
    const fallback = h.events[2]!;
    expect(fallback).toMatchObject({ rawBytes: 5, replyBytes: 5, workerTimingError: reason });
    expect(fallback.workerStartDeltaMs).toBeCloseTo(worker[0] - 100, 10);
    expect(fallback.workerEndDeltaMs).toBeCloseTo(worker[3] - 110, 10);
    expect(h.transfers).toEqual([0, 1]);
  }
});

test('worker GLB timings use page clock, preserve unknown fields and exclude unrelated resources and cache hits', async () => {
  const h = harness();
  h.entries.push(
    { ...timing, name: origin + '/worker.js' },
    { ...timing, name: origin + '/unrelated.glb' },
  );
  expect((await h.load()).source.byteLength).toBe(10);
  expect(h.events.map(e => e.name)).toEqual(['request', 'workerSource', 'decoded']);
  expect(h.workerResources).toEqual([
    { ...timing, startTime: 102, fetchStart: 103, responseEnd: 109 },
  ]);
  expect(h.entries).toHaveLength(0);
  h.settings.cache = async () => new Blob(['cached']);
  await h.load();
  expect(h.workerResources).toHaveLength(1);
});

test('completed fetch reaches the lap before decode without settling its request', async () => {
  const h = harness();
  const started = deferred<void>();
  const blocked = deferred<ArrayBuffer>();
  h.settings.decode = () => {
    started.resolve();
    return blocked.promise;
  };
  let settled = false;
  const load = h.decode.loadSource(url).finally(() => {
    settled = true;
  });
  await started.promise;
  await Promise.resolve();
  expect(h.workerResources).toEqual([
    { ...timing, startTime: 102, fetchStart: 103, responseEnd: 109 },
  ]);
  expect(h.entries).toHaveLength(0);
  expect(h.transfers).toEqual([0]);
  expect(settled).toBe(false);
  blocked.resolve(new ArrayBuffer(10));
  expect((await load).byteLength).toBe(10);
  expect(h.transfers).toEqual([0, 1]);
  expect(h.workerResources).toHaveLength(1);
});

test('unknown worker clock origin cannot publish invalid lap times or lose the reply', async () => {
  const h = harness(NaN);
  expect((await h.decode.loadSource(url)).byteLength).toBe(10);
  expect(h.workerResources).toEqual([]);
});

test('a Cache Storage miss fetches inside the resolver and still returns a Blob', async () => {
  const h = harness();
  h.settings.cache = async () => {
    h.entries.push(timing);
    return new Blob(['hello']);
  };
  const atDecode: number[] = [];
  h.settings.decode = async bytes => {
    atDecode.push(h.workerResources.length);
    return bytes;
  };
  await h.load();
  expect(atDecode).toEqual([1]);
  expect(h.events.map(e => e.name)).toEqual(['request', 'workerSource', 'decoded']);
  expect(h.workerResources).toHaveLength(1);
  h.settings.cache = async () => new Blob(['hello']);
  await h.load();
  expect(atDecode).toEqual([1, 1]);
  expect(h.workerResources).toHaveLength(1);
});

test('only the URL catch marks fallback, even across a concurrent byte reply', async () => {
  const h = harness();
  const started = deferred<void>();
  const blocked = deferred<ArrayBuffer>();
  h.settings.decode = async bytes => {
    if (bytes.byteLength === 5) {
      started.resolve();
      return blocked.promise;
    }
    return bytes;
  };
  const load = h.load();
  await started.promise;
  expect((await h.decode(new ArrayBuffer(3))).byteLength).toBe(3);
  expect(h.workerResources).toHaveLength(1);
  blocked.reject(Error('meshopt'));
  expect((await load).source.byteLength).toBe(5);
  expect(h.events.map(e => e.name)).toEqual([
    'request',
    'workerSource',
    'decodeFallback',
    'fallbackReason',
  ]);
  expect(h.workerResources).toHaveLength(1);
});

test('concurrent URL replies consume each timing once, including HTTP errors', async () => {
  const h = harness();
  const started = deferred<void>();
  const blocked = deferred<ArrayBuffer>();
  h.settings.decode = async () => {
    started.resolve();
    return blocked.promise;
  };
  const first = h.load();
  await started.promise;
  h.settings.status = 404;
  await expect(h.decode.loadSource('/world/b.glb')).rejects.toBeInstanceOf(HttpError);
  expect(h.workerResources).toContainEqual(
    expect.objectContaining({ name: origin + '/world/b.glb', responseStatus: 404 }),
  );
  blocked.resolve(new ArrayBuffer(10));
  await first;
  expect(h.workerResources).toHaveLength(2);
  expect(h.workerResources).toContainEqual(expect.objectContaining({ name: origin + url }));
});

test('overlapping fetch and cache replies keep nested wall times and lengths per attempt', async () => {
  const h = harness(900);
  const started = deferred<void>();
  const blocked = deferred<ArrayBuffer>();
  h.settings.decode = async bytes => {
    if (bytes.byteLength === 5) {
      started.resolve();
      return blocked.promise;
    }
    return new ArrayBuffer(12);
  };
  const first = h.load(true);
  await started.promise;
  h.settings.cache = async () => new Blob(['cached']);
  await h.load(false, 6);
  blocked.resolve(new ArrayBuffer(10));
  await first;
  for (const tile of [1, 2]) {
    const rows = h.events.filter(e => e.tile === tile);
    expect(rows.map(e => e.name)).toEqual([
      'request',
      'workerSource',
      'workerReceive',
      'workerTransform',
      'decoded',
    ]);
    const [, source, receive, transform] = rows;
    expect(receive).toMatchObject({ clock: 'wall', rawBytes: tile === 1 ? 5 : 6 });
    expect(transform).toMatchObject({ clock: 'wall', replyBytes: tile === 1 ? 10 : 12 });
    expect(source!.start).toBeLessThanOrEqual(receive!.start);
    expect(receive!.start).toBeLessThanOrEqual(receive!.end!);
    expect(receive!.end!).toBeLessThanOrEqual(transform!.start);
    expect(transform!.start).toBeLessThanOrEqual(transform!.end!);
    expect(transform!.end!).toBeLessThanOrEqual(source!.end!);
  }
  expect(h.transfers).toEqual([0, 1, 1]);
});

test('unknown or out-of-envelope clocks preserve the size mismatch cause and GLB', async () => {
  for (const origin of [NaN, 1100, 900]) {
    const h = harness(origin);
    const { json, bin } = triangle();
    const glb = glbOf(json, bin);
    const replyBytes = glb.byteLength;
    h.settings.decode = async () => glb;
    expect((await h.load(true, 6)).source.byteLength).toBe(replyBytes);
    const decoded = h.events.find(e => e.name === 'decoded')!;
    expect(decoded).toMatchObject({ rawBytes: 5, replyBytes });
    if (!Number.isFinite(origin)) {
      expect(decoded.workerTimingError).toBe('nonfinite');
      expect(decoded.workerStartDeltaMs).toBeUndefined();
      expect(decoded.workerEndDeltaMs).toBeUndefined();
    }
    expect(h.events.filter(e => e.name === 'fallbackReason').map(e => e.type)).toEqual([
      'sizeMismatch',
    ]);
    expect(
      h.events.filter(e => e.name === 'workerTransform' || e.name === 'workerReceive'),
    ).toHaveLength(origin === 900 ? 2 : 0);
  }
});

test('worker transform rejects missing and ambiguous decode or reply markers', () => {
  for (const marker of [
    'const glb = await response.arrayBuffer();',
    'const binary = request.binary === true && (bytes == null || bytes === glb.byteLength);',
    '.catch(() => glb)',
    'postMessage(reply);',
    'postMessage(reply, transfer);',
    'postMessage(reply, [glb]);',
  ]) {
    for (const replacement of ['', marker + marker]) {
      expect(() =>
        transform(workerPlugin(cityTracePlugin()), 'tile-worker', s =>
          s.replace(marker, replacement),
        ),
      ).toThrow('marker');
    }
  }
});

test('decoded counts each transferred batch buffer once and keeps packet bytes separate', async () => {
  const h = harness();
  const packet = new ArrayBuffer(16);
  new DataView(packet).setUint32(0, TILE_MAGIC, true);
  h.settings.decode = async () => packet;
  const { source } = await h.load(true);
  expect(h.events.find(e => e.name === 'decoded')).toMatchObject({
    rawBytes: 5,
    replyBytes: 16,
    preparedBytes: 52,
    preparedBatches: 1,
  });
  expect(h.transfers).toEqual([0, 3]);
  expect(packet.byteLength).toBe(0);
  const batch = h.decode.takePrepared!(source.buffer)!.batches[0]!;
  expect(batch.positions.buffer).toBe(batch.normals.buffer);
  expect(batch.positions.buffer).toBe(batch.colors.buffer);
  expect(batch.positions.buffer.byteLength).toBe(40);
  expect(batch.indices.buffer.byteLength).toBe(12);
});

test('worker timing counts unique surface storage before transfer and reports zero without preparation', async () => {
  const h = harness();
  const parts = readBinaryTile(tilePacket());
  const part = parts[0]!;
  const surfaces = planTileSurfaces(
    [
      {
        ...part,
        name: 'water',
        material: 'road_concrete',
        positions: new Float32Array([-1, 0, 0, 1, 0, 0, 0, 0, 1]),
      },
    ],
    [],
  );
  const ground = surfaces.ground!;
  surfaces.water!.overflow = ground.refs.subarray(0, 0);
  const buffers = tileSurfaceBuffers(surfaces);
  const bytes = buffers.reduce((n, b) => n + b.byteLength, 0);
  h.settings.surfaces = () => surfaces;
  h.settings.decode = async () => tilePacket();
  const { source } = await h.load(true);
  expect(source.buffer.__cityTiming).toMatchObject({
    preparedBytes: 52 + bytes,
    preparedSurfaceBytes: bytes,
  });
  expect(h.transfers).toEqual([0, 3 + buffers.length]);
  for (const buffer of buffers) expect(buffer.byteLength).toBe(0);
  const plain = await harness().load(false);
  expect(plain.source.buffer.__cityTiming).toMatchObject({
    preparedBytes: 0,
    preparedSurfaceBytes: 0,
  });
});
