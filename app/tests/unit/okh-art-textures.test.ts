import { afterEach, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import type { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Scene } from '@babylonjs/core/scene';
import { artUrl, parseCatalog } from '../../src/render/okh-art/catalog';
import { chooseCodec, parseKtx } from '../../src/render/okh-art/ktx';
import { cityArt, installCityArt } from '../../src/render/okh-art/textures';

function spec(id: string) {
  return {
    width: 4,
    height: 4,
    space: 'srgb' as const,
    bc7: id + '.bc7.ktx2',
    astc: id + '.astc.ktx2',
    webp: id + '.webp',
  };
}
const entry = { low: spec('low'), medium: spec('mid'), high: spec('high'), film: spec('film') };
const model = {
  title: 'house',
  lods: [
    {
      url: 'models/a.glb',
      triangles: 1,
      materials: { wall: 'tile' },
      lights: { day: 'tile', night: 'tile', dusk: 'tile' },
    },
  ],
};
const catalog = {
  version: 1 as const,
  textures: { tile: entry, alias: entry, 'atlas-tree/0': entry },
  objects: { station: model, house: model },
};
test('catalog validates all tiers and object references before publishing', () => {
  expect(parseCatalog(catalog)).toEqual(catalog);
  for (const path of ['/a', '//evil', 'https://evil', 'a/../a', 'a/%2e%2e/a', 'a\\b', 'a?q']) {
    expect(() => artUrl(path)).toThrow();
    const bad = structuredClone(catalog);
    bad.textures.tile.film.astc = path;
    expect(() => parseCatalog(bad)).toThrow();
  }
  const bad = structuredClone(catalog);
  bad.objects.house.lods[0]!.lights.day = 'missing';
  expect(() => parseCatalog(bad)).toThrow();
});

function ktx(format = 146) {
  const data = new ArrayBuffer(256);
  new Uint8Array(data).set([171, 75, 84, 88, 32, 50, 48, 187, 13, 10, 26, 10]);
  const v = new DataView(data);
  [format, 1, 4, 4, 0, 0, 1, 3, 0, 152, 44].forEach((n, i) => v.setUint32(12 + i * 4, n, true));
  v.setUint32(152, 44, true);
  for (let i = 0; i < 3; i++)
    [240 - i * 16, 16, 16].forEach((n, j) => v.setBigUint64(80 + i * 24 + j * 8, BigInt(n), true));
  return data;
}
test('KTX2 rejects malformed headers, metadata, mip ranges and lengths', () => {
  expect(parseKtx(ktx(), 'bc7', entry.low).map(m => m.width)).toEqual([4, 2, 1]);
  expect(parseKtx(ktx(165), 'astc', { ...entry.low, space: 'linear' })).toHaveLength(3);
  for (const [offset, value] of [
    [0, 0],
    [12, 145],
    [40, 2],
    [44, 1],
    [48, 80],
    [80, 224],
    [80, 239],
    [80, 256],
    [88, 15],
    [96, 0],
    [128, 16],
  ] as const) {
    const buffer = ktx();
    new DataView(buffer).setUint32(offset, value, true);
    expect(() => parseKtx(buffer, 'bc7', entry.low)).toThrow();
  }
});
test('WebGL selects BC7 only for block aligned dimensions and uses ASTC or WebP otherwise', () => {
  const gl = { getExtension: () => ({}) } as unknown as WebGL2RenderingContext;
  expect(chooseCodec(gl, entry.low)).toBe('bc7');
  expect(chooseCodec(gl, { ...entry.low, width: 5 })).toBe('astc');
  expect(chooseCodec(undefined, entry.low)).toBe('webp');
  expect(chooseCodec({ ...gl, getExtension: () => null }, entry.low)).toBe('webp');
});

const originalFetch = globalThis.fetch;
const bitmap = globalThis.createImageBitmap;
let engine: NullEngine;
afterEach(() => {
  engine?.dispose();
  globalThis.fetch = originalFetch;
  globalThis.createImageBitmap = bitmap;
});
const flush = () => Bun.sleep(5);
function setup() {
  engine = new NullEngine();
  const scene = new Scene(engine);
  const requests: {
    path: string;
    finish: (response: Response) => void;
    signal?: AbortSignal | null;
    cache?: RequestCache;
  }[] = [];
  globalThis.fetch = ((url: string, init?: RequestInit) =>
    new Promise<Response>(finish => {
      requests.push({ path: url, finish, signal: init?.signal, cache: init?.cache });
    })) as typeof fetch;
  globalThis.createImageBitmap = async () => ({ width: 4, height: 4, close() {} }) as ImageBitmap;
  return { scene, requests };
}
async function start(graphicsLost?: AbortSignal) {
  const { scene, requests } = setup();
  expect(await installCityArt(scene, 'low')).toBeUndefined();
  expect(requests).toHaveLength(0);
  engine.getRenderingCanvas = () => ({}) as HTMLCanvasElement;
  const first = installCityArt(scene, 'low', undefined, graphicsLost);
  const second = installCityArt(scene, 'low');
  expect(requests.map(r => r.path)).toEqual(['/assets/okh-nb3/catalog.json']);
  requests[0]!.finish(Response.json(catalog));
  const art = (await first)!;
  expect(art).toBeDefined();
  expect(await second).toBe(art);
  expect(cityArt(scene)).toBe(art);
  return { scene, requests, art };
}
test('context loss cancels pending art before the next page can restore WebGL', async () => {
  const lost = new AbortController();
  const { scene, requests, art } = await start(lost.signal);
  const seen: Texture[] = [];
  art.watch('tile', tex => seen.push(tex));
  expect(requests[1]!.signal?.aborted).toBe(false);
  lost.abort();
  expect(requests[1]!.signal?.aborted).toBe(true);
  requests[1]!.finish(new Response('late'));
  art.watch('alias', tex => seen.push(tex));
  await flush();
  expect(seen).toHaveLength(0);
  expect(requests).toHaveLength(2);
  expect(cityArt(scene)).toBeUndefined();
  scene.dispose();
});
test('revalidate the shared catalog while allowing content-addressed textures to stay cached', async () => {
  const { scene, requests, art } = await start();
  const stop = art.watch('tile', () => {});
  expect(requests[0]?.cache).toBe('no-cache');
  expect(requests[1]?.cache ?? 'default').toBe('default');
  stop();
  scene.dispose();
});
test('aliases share live textures until last unsubscribe, including across equal tiers', async () => {
  const { scene, requests, art } = await start();
  const seen: Texture[] = [];
  const stop = art.watch('tile', tex => seen.push(tex));
  art.setQuality('high');
  art.setQuality('high');
  expect(requests.map(r => r.path)).toEqual(['catalog.json', 'low.webp', 'film.webp'].map(artUrl));
  requests[2]!.finish(new Response('ok'));
  await flush();
  requests[1]!.finish(new Response('late'));
  await flush();
  const end = art.watch('alias', tex => seen.push(tex));
  expect(seen).toHaveLength(2);
  expect(seen[1]).toBe(seen[0]!);
  expect(seen[0]!.gammaSpace).toBe(false);
  expect(seen[0]!.invertY).toBe(false);
  stop();
  stop();
  expect(scene.textures).toHaveLength(1);
  end();
  expect(scene.textures).toHaveLength(0);
});
test('failed replacement preserves the displayed texture and teardown cancels pending callbacks', async () => {
  const { scene, requests, art } = await start();
  const seen: Texture[] = [];
  art.watch('atlas-tree/0', tex => seen.push(tex));
  requests[1]!.finish(new Response('ok'));
  await flush();
  expect(seen[0]?.wrapU).toBe(0);
  art.setQuality('medium');
  requests[2]!.finish(new Response('', { status: 404 }));
  await flush();
  expect(scene.textures).toEqual(seen);
  art.setQuality('high');
  scene.dispose();
  expect(cityArt(scene)).toBeUndefined();
  expect(requests[3]!.path).toBe(artUrl('film.webp'));
  expect(requests[3]!.signal?.aborted).toBe(true);
  requests[3]!.finish(new Response('late'));
  await flush();
  expect(seen).toHaveLength(1);
});

test('native upload uses UNORM, restores the previous binding and frees failed handles', async () => {
  const { art, requests } = await start();
  const calls: unknown[][] = [];
  const handle = {};
  const previous = {};
  const bound: unknown[] = [];
  let deleted = false;
  engine._gl = {
    getExtension: () => ({}),
    getParameter: () => previous,
    createTexture: () => handle,
    bindTexture: (_: unknown, t: unknown) => bound.push(t),
    texStorage2D: () => {},
    compressedTexSubImage2D: (...args: unknown[]) => calls.push(args),
    getError: () => 1,
    NO_ERROR: 0,
    deleteTexture: (t: unknown) => {
      deleted = t === handle;
    },
  } as unknown as WebGL2RenderingContext;
  Object.defineProperty(engine, 'webGLVersion', { value: 2 });
  const seen: Texture[] = [];
  art.watch('tile', t => seen.push(t));
  expect(requests[1]?.path).toEqual(artUrl(entry.low.bc7));
  requests[1]!.finish(new Response(ktx()));
  await flush();
  expect(calls.map(c => c[6])).toEqual([0x8e8c, 0x8e8c, 0x8e8c]);
  expect(bound).toEqual([handle, previous]);
  expect(deleted).toBe(true);
  expect(requests[2]?.path).toBe(artUrl(entry.low.webp));
  requests[2]!.finish(new Response('ok'));
  await flush();
  expect(seen).toHaveLength(1);
});
test('queued loads are bounded and unsubscribing cancels queued and active work', async () => {
  const { scene, requests } = setup();
  engine.getRenderingCanvas = () => ({}) as HTMLCanvasElement;
  const job = installCityArt(scene, 'low');
  const keys = Array.from({ length: 20 }, (_, i) => 'key' + i);
  const tiles = Object.fromEntries(keys.map(k => [k, { ...entry, low: spec(k) }]));
  requests[0]!.finish(Response.json({ ...catalog, textures: { ...catalog.textures, ...tiles } }));
  const art = (await job)!;
  const stop = keys.map(k => art.watch(k, () => {}));
  expect(requests).toHaveLength(7);
  for (const end of stop) end();
  for (const request of requests.slice(1)) {
    expect(request.signal?.aborted).toBe(true);
    request.finish(new Response('late'));
  }
  await flush();
  expect(requests).toHaveLength(7);
  expect(scene.textures).toHaveLength(0);
});

test('a missing or invalid catalog leaves the scene without a library', async () => {
  for (const response of [
    new Response('', { status: 404 }),
    Response.json({ ...catalog, objects: {} }),
  ]) {
    const { scene, requests } = setup();
    engine.getRenderingCanvas = () => ({}) as HTMLCanvasElement;
    const job = installCityArt(scene, 'low');
    requests[0]!.finish(response);
    expect(await job).toBeUndefined();
    expect(cityArt(scene)).toBeUndefined();
    engine.dispose();
  }
});

test('returning to a displayed tier cancels the replacement without rebinding', async () => {
  const { art, requests, scene } = await start();
  const seen: Texture[] = [];
  const end = art.watch('tile', tex => seen.push(tex));
  requests[1]!.finish(new Response('ok'));
  await flush();
  art.setQuality('medium');
  art.setQuality('low');
  expect(requests[2]!.signal?.aborted).toBe(true);
  requests[2]!.finish(new Response('late'));
  await flush();
  expect(seen).toHaveLength(1);
  expect(requests).toHaveLength(3);
  expect(scene.textures).toEqual(seen);
  end();
});

test('new textures respect the active filtering level after late loads and tier switches', async () => {
  const { art, requests } = await start();
  const seen: Texture[] = [];
  const end = art.watch('tile', texture => seen.push(texture));
  requests[1]!.finish(new Response('ok'));
  await flush();
  expect(seen[0]!.anisotropicFilteringLevel).toBe(1);
  art.setQuality('high');
  requests[2]!.finish(new Response('ok'));
  await flush();
  expect(seen[1]!.anisotropicFilteringLevel).toBe(8);
  end();
});
