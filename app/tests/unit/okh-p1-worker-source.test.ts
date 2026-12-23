import { afterEach, expect, spyOn, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Scene } from '@babylonjs/core/scene';
import { HttpError } from '../../src/app/world-cache';
import { TileBudget } from '../../src/render/tile-budget';
import type { TileDecoder } from '../../src/render/tile-client';
import { importChunk } from '../../src/render/world-import';
import { loadWorld, type LoadWorldDeps } from '../../src/render/world';
import { source } from './okh-w2-c4-staging.fixture';

const url = '/okhtyrka/okhtyrka-7_3.glb?v=a%20b&rev=2';
const far = '/okhtyrka/region-7_3-far.glb?v=c';
const cacheDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'caches');
let cleanup: () => void;
afterEach(() => cleanup());

function fixture(failure?: Error) {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const requests: string[] = [];
  const matches: string[] = [];
  const loaded: unknown[] = [];
  const progress: number[] = [];
  const sources: unknown[][] = [];
  const conversions: boolean[] = [];
  const fetchSpy = spyOn(globalThis, 'fetch').mockImplementation((async (
    input: RequestInfo | URL,
  ) => {
    requests.push(String(input));
    return new Response(new Uint8Array([1, 2]));
  }) as typeof fetch);
  Object.defineProperty(globalThis, 'caches', {
    configurable: true,
    value: {
      async open() {
        return {
          async match(key: string) {
            matches.push(key);
            return undefined;
          },
          async put() {},
        };
      },
    },
  });
  cleanup = () => {
    fetchSpy.mockRestore();
    if (cacheDescriptor) Object.defineProperty(globalThis, 'caches', cacheDescriptor);
    else Reflect.deleteProperty(globalThis, 'caches');
    engine.dispose();
  };
  const decode: TileDecoder = async (bytes, binary) => {
    conversions.push(!!binary);
    return new Uint8Array([...new Uint8Array(bytes), 3]).buffer;
  };
  decode.loadSource = async (...args) => {
    sources.push(args);
    if (failure) throw failure;
    return new Uint8Array([4, 5]).buffer;
  };
  const deps: LoadWorldDeps = {
    decodeTile: decode,
    importMeshes: (async (input: unknown) => {
      loaded.push(input);
      return { meshes: [MeshBuilder.CreateBox('static/outdoor/road', {}, scene)] };
    }) as never,
  };
  const report = (value: number) => {
    progress.push(value);
  };
  const staged = (key = url, callback = report, bctBytes?: number) =>
    importChunk(scene, key, 2, callback, deps, bctBytes, 'staged');
  return { scene, deps, staged, report, requests, matches, loaded, progress, sources, conversions };
}

test('eager spawn decodes bytes, staged far and near use the original versioned worker URLs', async () => {
  const f = fixture();
  const world = await loadWorld(
    f.scene,
    {
      ...source,
      glbUrl: url,
      glbBytes: 2,
      spawnChunkId: 'a',
      chunks: [{ id: 'a', glbUrl: url, glbBytes: 2, farUrl: far, farBytes: 77, centre: [0, 0] }],
    },
    f.report,
    () => {},
    f.deps,
  );
  expect(f.sources).toEqual([]);
  expect(f.progress).toEqual([1]);
  const budget = new TileBudget(f.scene, () => 4, { now: () => 0, async nextFrame() {} });
  for (const variant of ['far', 'near'] as const) {
    expect(
      await world.loadCityChunk!('a', variant, {
        budget,
        isCurrent: () => true,
        async prepare() {
          return () => {};
        },
      }),
    ).toBe(true);
  }
  expect(f.sources).toEqual([
    [far, 77],
    [url, 2],
  ]);
  expect(f.requests).toEqual([url]);
  expect(f.matches).toEqual([url]);
  expect(f.conversions).toEqual([false]);
  expect(f.loaded).toEqual([
    new Uint8Array([1, 2, 3]),
    new Uint8Array([4, 5]),
    new Uint8Array([4, 5]),
  ]);
});

for (const status of [404, 503])
  test('worker HTTP ' + status + ' is terminal for the import', async () => {
    const error = new HttpError(status, url);
    const f = fixture(error);
    await expect(f.staged()).rejects.toBe(error);
    expect(f.sources).toEqual([[url, 2]]);
    expect(f.requests).toEqual([]);
    expect(f.matches).toEqual([]);
    expect(f.loaded).toEqual([]);
    expect(f.progress).toEqual([]);
  });

test('worker crash falls back through cache and ordinary byte decode once', async () => {
  const f = fixture(Error('worker crashed'));
  await f.staged();
  expect(f.sources).toEqual([[url, 2]]);
  expect(f.matches).toEqual([url]);
  expect(f.requests).toEqual([url]);
  expect(f.loaded).toEqual([new Uint8Array([1, 2, 3])]);
  expect(f.progress).toEqual([1]);
});

for (const stage of ['progress', 'loader'])
  test(stage + ' failure after worker success never retries', async () => {
    const f = fixture();
    const error = Error(stage);
    if (stage === 'loader')
      f.deps.importMeshes = async () => {
        throw error;
      };
    await expect(
      f.staged(url, value => {
        f.report(value);
        if (stage === 'progress') throw error;
      }),
    ).rejects.toBe(error);
    expect(f.progress).toEqual([1]);
    expect(f.sources).toEqual([[url, 2]]);
    expect(f.matches).toEqual([]);
    expect(f.requests).toEqual([]);
  });

test('other models, editor and noncanonical URLs retain byte decode', async () => {
  const f = fixture();
  const keys = [
    '/world/model.glb',
    '/okhtyrka/hero.glb',
    '/__bell-dev/bake/123' + url,
    url.slice(1),
    'https://elsewhere.invalid' + url,
  ];
  for (const key of keys) await f.staged(key);
  expect(f.sources).toEqual([]);
  expect(f.requests).toEqual(keys);
  expect(f.conversions).toEqual(keys.map(() => false));
});

test('binary conversion and damaged sidecar fallback both retain page loading', async () => {
  const f = fixture();
  f.deps.binaryTiles = true;
  await f.staged();
  await f.staged(url, f.report, 99);
  expect(f.sources).toEqual([]);
  expect(f.requests).toEqual([url, url.replace('.glb', '.bct'), url]);
  expect(f.conversions).toEqual([true, false]);
});

test('byte-only and disabled decoders keep the staged page path', async () => {
  const f = fixture();
  f.deps.decodeTile = async data => data;
  await f.staged();
  f.deps.decodeTile = null;
  await f.staged();
  expect(f.requests).toEqual([url, url]);
  expect(f.loaded[0]).toEqual(new Uint8Array([1, 2]));
  expect(f.loaded[1]).toBeString();
});

for (const failure of [new HttpError(503, url), Error('crash')])
  test('worker binary source handles ' + failure.message, async () => {
    const f = fixture(failure);
    f.deps.workerBinaryTiles = true;
    if (failure instanceof HttpError) {
      await expect(f.staged()).rejects.toBe(failure);
      expect(f.matches).toEqual([]);
      expect(f.requests).toEqual([]);
    } else {
      await f.staged();
      expect(f.matches).toEqual([url]);
      expect(f.requests).toEqual([url]);
      expect(f.conversions).toEqual([false]);
    }
    expect(f.sources).toEqual([[url, 2, true]]);
  });

test('progress failure on cached recovery is terminal', async () => {
  const f = fixture(Error('crash'));
  f.deps.workerBinaryTiles = true;
  const error = Error('progress');
  await expect(
    f.staged(url, () => {
      throw error;
    }),
  ).rejects.toBe(error);
  expect(f.requests).toEqual([url]);
  expect(f.loaded).toEqual([]);
});

test('worker binary leaves eager, non-city and left-handed routing unchanged', async () => {
  const f = fixture();
  f.deps.workerBinaryTiles = true;
  await importChunk(f.scene, url, 2, f.report, f.deps);
  await f.staged('/world/model.glb');
  f.scene.useRightHandedSystem = false;
  await f.staged();
  expect(f.sources).toEqual([[url, 2]]);
  expect(f.conversions).toEqual([false, false]);
});

test('invalid worker bytes recover from versioned cache even after byte decode detaches and fails', async () => {
  const f = fixture();
  f.deps.workerBinaryTiles = true;
  const decoder = f.deps.decodeTile!;
  f.deps.decodeTile = Object.assign(
    async (buffer: ArrayBuffer, binary?: boolean) => {
      f.conversions.push(!!binary);
      structuredClone(buffer, { transfer: [buffer] });
      throw Error('transfer failed');
    },
    { loadSource: decoder.loadSource },
  );
  Object.defineProperty(globalThis, 'caches', {
    configurable: true,
    value: {
      async open() {
        return {
          async match(key: string) {
            f.matches.push(key);
            return new Response(new Uint8Array([9, 8]));
          },
        };
      },
    },
  });
  await f.staged();
  expect(f.sources).toEqual([[url, 2, true]]);
  expect(f.matches).toEqual([url]);
  expect(f.requests).toEqual([]);
  expect(f.conversions).toEqual([false]);
  expect(f.loaded).toEqual([new Uint8Array([9, 8])]);
  expect(f.progress).toEqual([1]);
});

test('disposed scene cannot recover or publish a late worker response', async () => {
  const f = fixture();
  f.deps.workerBinaryTiles = true;
  const loading = f.staged();
  f.scene.dispose();
  await expect(loading).rejects.toThrow('disposed');
  expect(f.matches).toEqual([]);
  expect(f.loaded).toEqual([]);
});

test('worker rejection after disposal never starts page recovery', async () => {
  const f = fixture(Error('worker stopped'));
  f.deps.workerBinaryTiles = true;
  const loading = f.staged();
  f.scene.dispose();
  await expect(loading).rejects.toThrow();
  expect(f.requests).toEqual([]);
  expect(f.matches).toEqual([]);
});
