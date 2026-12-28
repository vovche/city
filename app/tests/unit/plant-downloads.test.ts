import { afterEach, expect, test } from 'bun:test';
import { loadHedges } from '../../src/render/cover/load-hedges';
import { loadTreeLibrary } from '../../src/render/forest/tree-file';

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function respond(answer: (url: string) => Response) {
  const calls: string[] = [];
  globalThis.fetch = (async (url: string) => {
    calls.push(url);
    return answer(url);
  }) as unknown as typeof fetch;
  return calls;
}

test('hedges share the vegetation version and make no request on older maps', async () => {
  const calls = respond(() => Response.json([]));
  expect(await loadHedges('/town')).toEqual([]);
  expect(calls).toBeEmpty();
  await loadHedges('/town', 'vegetation.bin?v=2026-07');
  await loadHedges('/preview', 'vegetation.bin');
  expect(calls).toEqual(['/town/hedges.json?v=2026-07', '/preview/hedges.json']);
});

test('the tree library reads the first manifest response to choose its geometry', async () => {
  const manifest = { base: { file: 'small.bin' }, near: { file: 'large.bin' } };
  const calls = respond(url =>
    url.endsWith('.json') ? Response.json(manifest) : new Response(null, { status: 404 }),
  );
  for (const lean of [true, false]) {
    calls.length = 0;
    await expect(loadTreeLibrary('/models', lean)).rejects.toThrow('small.bin: 404');
    expect(calls.filter(url => url.endsWith('.json'))).toEqual(['/models/trees.json']);
    expect(calls.includes('/models/large.bin')).toBe(!lean);
  }
});

test('a host serving its start page for missing files still gets stand-in trees', async () => {
  const calls = respond(() => new Response('<html></html>'));
  expect(await loadTreeLibrary('/models', false)).toBeNull();
  expect(calls).toEqual(['/models/trees.json']);
});
