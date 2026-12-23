// OKH-W2-C4: every atlas file crosses the network once per session, however many tiles use it.
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { atlasUrlResolver, resetAtlasDownloads } from '../../src/render/shared-textures';

const realFetch = globalThis.fetch;
let requests: string[] = [];

beforeEach(() => {
  requests = [];
  resetAtlasDownloads();
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    requests.push(url);
    return new Response(new Blob(['atlas']), { status: url.includes('missing') ? 404 : 200 });
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  resetAtlasDownloads();
});

const A = 'atlases/0e718a4df460350d.webp';
const B = 'atlases/313be18bc3e8996e.jpg';

describe('atlas downloads', () => {
  test('N tiles x 2 atlases make exactly 2 network requests', async () => {
    const tiles = ['okhtyrka-0_0', 'okhtyrka-0_1', 'okhtyrka-1_0', 'okhtyrka-1_1-far'];
    const urls: string[] = [];
    // the importer resolves tiles concurrently as well as one after another
    await Promise.all(
      tiles.flatMap(tile => {
        const resolve = atlasUrlResolver(`/okhtyrka/${tile}.glb?v=abc`);
        return [A, B].map(async atlas => urls.push(await resolve(atlas)));
      }),
    );
    for (const tile of tiles) {
      const resolve = atlasUrlResolver(`/okhtyrka/${tile}.glb?v=abc`);
      urls.push(await resolve(A));
    }
    expect(requests.sort()).toEqual([`/okhtyrka/${A}`, `/okhtyrka/${B}`]);
    // every tile got an in-memory URL, not the network one
    expect(urls.every(url => url.startsWith('blob:'))).toBe(true);
  });

  test('non-atlas URIs are left alone and a failed download is retried by the next tile', async () => {
    const resolve = atlasUrlResolver('/okhtyrka/t.glb');
    expect(await resolve('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA');
    expect(requests).toHaveLength(0);
    const gone = 'atlases/aaaaaaaaaaaaaaaa.png';
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      requests.push(String(input));
      return new Response('no', { status: 404 });
    }) as typeof fetch;
    // the loader gets the network URL back and reports the error itself
    expect(await resolve(gone)).toBe(`/okhtyrka/${gone}`);
    expect(await resolve(gone)).toBe(`/okhtyrka/${gone}`);
    expect(requests).toHaveLength(2);
  });
});
