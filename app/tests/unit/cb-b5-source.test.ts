import { expect, test } from 'bun:test';
import { CityStreamer } from '../../src/app/city-streamer';
import { DEFAULT_TUNING } from '../../src/app/stream-policy';
import { resolveCitySource } from '../../src/app/world-source';
import { changedTiles, packageRoot } from '../../src/build/bake-api';

test('a package switch waits for the entire active stream batch and excludes new ticks', async () => {
  const started: string[] = [];
  let finish!: () => void;
  let release!: () => void;
  const batch = new Promise<void>(ok => (finish = ok));
  const gate = new Promise<void>(ok => (release = ok));
  const streamer = new CityStreamer({
    tiles: ['a', 'b'].map((id, i) => ({
      id,
      centre: [100 + i, 0] as [number, number],
      hasFar: true,
    })),
    getPosition: () => ({ x: 0, z: 0 }),
    load: async id => {
      started.push(id);
      await batch;
      return true;
    },
    unload: () => {},
    tuning: { ...DEFAULT_TUNING, maxConcurrent: 1 },
    tickMs: 50,
    yieldFrame: () => Promise.resolve(),
  });
  streamer.update(0);
  const swap = streamer.withPaused(async () => {
    started.push('switch');
    await gate;
  });
  expect(started).toEqual(['a']);
  finish();
  for (let i = 0; i < 6; i++) await Promise.resolve();
  streamer.update(400);
  expect(started).toEqual(['a', 'switch']);
  release();
  await swap;
  await expect(
    streamer.withPaused(async () => {
      throw new Error('bad revision');
    }),
  ).rejects.toThrow('bad revision');
  streamer.update(600);
  expect(started).toEqual(['a', 'switch', 'b']);
});

const id = '01a56e95-d217-4a01-8c0e-c4312277aaba';
const root = '/__bell-dev/bake/' + id + '/okhtyrka';
test('preview world and all near/far assets use the one pinned id without touching public', async () => {
  const old = globalThis.fetch;
  const seen: string[] = [];
  globalThis.fetch = (async (url: string) => {
    seen.push(url);
    if (url === root + '/world.json') return Response.json({ buildingIds: [] });
    if (url === root + '/chunks.json')
      return Response.json({
        format: 1,
        world: 'example',
        spawn: '4_4',
        tileSize: 920,
        chunks: [
          {
            id: '4_4',
            centre: [-460, -460],
            glb: 'okhtyrka-4_4.glb',
            bytes: 1,
            triangles: 0,
            far: { glb: 'okhtyrka-4_4-far.glb', bytes: 1, triangles: 0 },
          },
        ],
      });
    return new Response('', { status: 404 });
  }) as unknown as typeof fetch;
  try {
    expect(packageRoot(id)).toBe(root);
    expect(() => packageRoot('../escape')).toThrow();
    const { source, cityPackage } = await resolveCitySource(root);
    expect(source.glbUrl).toBe(root + '/okhtyrka-4_4.glb');
    expect(source.chunks?.[0]?.farUrl).toBe(root + '/okhtyrka-4_4-far.glb');
    expect(cityPackage.worldVersion).toBe('example');
    expect(seen.every(url => url.startsWith(root + '/'))).toBe(true);
  } finally {
    globalThis.fetch = old;
  }
});

test('compare content across skipped previews and rollback, preserve outer region on first switch', () => {
  const manifest = [{ id: '2_1' }, { id: '2_2' }, { id: 'r1_2' }];
  const a = { '2_1': 'a', '2_2': 'b', r1_2: 'z' };
  const b = { '2_1': 'x', '2_2': 'b', r1_2: 'z' };
  expect([...changedTiles(manifest, a, b)]).toEqual(['2_1']);
  expect([...changedTiles(manifest, b, a)]).toEqual(['2_1']);
  expect([...changedTiles(manifest, undefined, b)]).toEqual(['2_1', '2_2']);
  expect([...changedTiles(manifest, b, undefined)]).toEqual(['2_1', '2_2']);
  expect(() => changedTiles(manifest, b, { ...a, '1_1': '1' })).toThrow();
  expect(() => changedTiles(manifest, b, { '2_1': 'a' })).toThrow();
});
