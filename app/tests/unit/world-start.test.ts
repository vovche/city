import { afterEach, expect, test } from 'bun:test';
import { resolveCitySource, resolveWorldSource } from '../../src/app/world-source';

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

function mockPackage(failures = 0) {
  const calls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input), 'https://example.test');
    calls.push(url.pathname);
    if (url.pathname === '/okhtyrka/world.version') return new Response('release');
    if (url.pathname === '/okhtyrka/world.json') return Response.json({ buildingIds: [] });
    if (url.pathname === '/okhtyrka/chunks.json') {
      if (failures-- > 0) return new Response('', { status: 503 });
      return Response.json({
        format: 1,
        world: 'example',
        spawn: '4_4',
        tileSize: 920,
        chunks: [{ id: '4_4', centre: [-460, -460], glb: 'tile.glb', bytes: 1, triangles: 0 }],
      });
    }
    return new Response('', { status: 404 });
  }) as typeof fetch;
  return calls;
}

test('the loader joins the early map lookup and keeps its tile version', async () => {
  const calls = mockPackage();
  const early = resolveCitySource();
  const result = await resolveWorldSource(early);
  expect(result).toBe(await early);
  expect(result.source.glbUrl).toEndWith('-release');
  expect(calls.sort()).toEqual([
    '/okhtyrka/chunks.json',
    '/okhtyrka/heroes.json',
    '/okhtyrka/world.json',
    '/okhtyrka/world.version',
  ]);
});

test('if the first request failed the normal loader can fetch the map again', async () => {
  const calls = mockPackage(1);
  const early = resolveCitySource().catch(() => null);
  const result = await resolveWorldSource(early);
  expect(result.source.spawnChunkId).toBe('4_4');
  expect(calls.filter(url => url.endsWith('chunks.json'))).toHaveLength(2);
});

test('a persistent failure still reaches the loading screen', async () => {
  const calls = mockPackage(2);
  const early = resolveCitySource().catch(() => null);
  await expect(resolveWorldSource(early)).rejects.toThrow('chunks.json');
  expect(calls.filter(url => url.endsWith('chunks.json'))).toHaveLength(2);
});
