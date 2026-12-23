import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import {
  BELL_WORLD_CACHE,
  fetchCached,
  fetchCachedText,
  isCacheStorageAvailable,
  pruneWorldCache,
  resolveCachedAsset,
} from '../../src/app/world-cache';

describe('world-cache', () => {
  const originalCaches = globalThis.caches;
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.caches = originalCaches;
    globalThis.fetch = originalFetch;
  });

  describe('when caches is unavailable', () => {
    beforeEach(() => {
      // @ts-expect-error test override
      globalThis.caches = undefined;
    });

    test('isCacheStorageAvailable reports false', () => {
      expect(isCacheStorageAvailable()).toBe(false);
    });

    test('resolveCachedAsset returns original url directly', async () => {
      const asset = await resolveCachedAsset('/world/model.glb?v=abc123');
      expect(asset.url).toBe('/world/model.glb?v=abc123');
      expect(asset.dispose).toBeUndefined();
    });

    test('pruneWorldCache returns 0', async () => {
      expect(await pruneWorldCache('abc123')).toBe(0);
    });
  });

  describe('with mock CacheStorage', () => {
    let mockStorage: Map<string, Response>;

    beforeEach(() => {
      mockStorage = new Map<string, Response>();

      const mockCache = {
        async match(request: string | Request) {
          const url = typeof request === 'string' ? request : request.url;
          const match = mockStorage.get(url);
          return match ? match.clone() : undefined;
        },
        async put(request: string | Request, response: Response) {
          const url = typeof request === 'string' ? request : request.url;
          mockStorage.set(url, response.clone());
        },
        async delete(request: string | Request) {
          const url = typeof request === 'string' ? request : request.url;
          return mockStorage.delete(url);
        },
        async keys() {
          return Array.from(mockStorage.keys()).map(url => new Request(url));
        },
      } as unknown as Cache;

      globalThis.caches = {
        async open(name: string) {
          if (name !== BELL_WORLD_CACHE) throw new Error(`Unexpected cache: ${name}`);
          return mockCache;
        },
      } as unknown as CacheStorage;
    });

    test('pruneWorldCache deletes entries whose ?v= differs from active hash', async () => {
      mockStorage.set(
        'http://localhost/world/model.glb?v=old111',
        new Response('old-glb-1', { status: 200 }),
      );
      mockStorage.set(
        'http://localhost/world/zones.json?v=old111',
        new Response('{"zones":1}', { status: 200 }),
      );
      mockStorage.set(
        'http://localhost/world/model.glb?v=new222',
        new Response('new-glb-2', { status: 200 }),
      );
      mockStorage.set(
        'http://localhost/world/world.json',
        new Response('{"spawn":{}}', { status: 200 }),
      );

      const pruned = await pruneWorldCache('new222');
      expect(pruned).toBe(2);

      expect(mockStorage.has('http://localhost/world/model.glb?v=old111')).toBe(false);
      expect(mockStorage.has('http://localhost/world/zones.json?v=old111')).toBe(false);
      expect(mockStorage.has('http://localhost/world/model.glb?v=new222')).toBe(true);
      expect(mockStorage.has('http://localhost/world/world.json')).toBe(true);
    });

    test('resolveCachedAsset returns blob URL on cache hit without network call', async () => {
      const cachedBytes = new Uint8Array([1, 2, 3, 4]);
      mockStorage.set(
        'http://localhost/world/model.glb?v=hash1',
        new Response(cachedBytes, {
          status: 200,
          headers: { 'content-type': 'model/gltf-binary' },
        }),
      );

      let fetchCalled = false;
      // @ts-expect-error test mock
      globalThis.fetch = async () => {
        fetchCalled = true;
        throw new Error('should not fetch on cache hit');
      };

      let progressFraction = 0;
      const asset = await resolveCachedAsset('http://localhost/world/model.glb?v=hash1', p => {
        progressFraction = p;
      });

      expect(fetchCalled).toBe(false);
      expect(progressFraction).toBe(1);
      expect(asset.url.startsWith('blob:')).toBe(true);
      expect(typeof asset.dispose).toBe('function');
      asset.dispose?.();
    });

    test('resolveCachedAsset fetches, caches and returns blob URL on cache miss', async () => {
      const glbBytes = new Uint8Array([10, 20, 30, 40]);
      let fetchUrl = '';
      // @ts-expect-error test mock
      globalThis.fetch = async (url: string) => {
        fetchUrl = url;
        return new Response(glbBytes, {
          status: 200,
          headers: {
            'content-type': 'model/gltf-binary',
            'content-length': String(glbBytes.length),
          },
        });
      };

      let progress = 0;
      const targetUrl = 'http://localhost/world/model.glb?v=fresh99';
      const asset = await resolveCachedAsset(targetUrl, p => {
        progress = p;
      });

      expect(fetchUrl).toBe(targetUrl);
      expect(progress).toBe(1);
      expect(asset.url.startsWith('blob:')).toBe(true);
      expect(mockStorage.has(targetUrl)).toBe(true);
      asset.dispose?.();
    });

    test('fetchCached returns cached response if present or stores fetched response', async () => {
      mockStorage.set(
        'http://localhost/world/zones.json?v=abc',
        new Response('{"cached":true}', { status: 200 }),
      );

      const hit = await fetchCached('http://localhost/world/zones.json?v=abc');
      expect(await hit.text()).toBe('{"cached":true}');

      // Miss scenario
      // @ts-expect-error test mock
      globalThis.fetch = async () => new Response('{"fresh":true}', { status: 200 });
      const miss = await fetchCached('http://localhost/world/zones.json?v=xyz');
      expect(await miss.text()).toBe('{"fresh":true}');
      expect(mockStorage.has('http://localhost/world/zones.json?v=xyz')).toBe(true);
    });

    test('fetchCachedText updates cache on fresh fetch and falls back to cache on offline', async () => {
      // 1. Fresh online fetch
      // @ts-expect-error test mock
      globalThis.fetch = async () => new Response('{"version":1}', { status: 200 });

      const text = await fetchCachedText('http://localhost/world/world.json');
      expect(text).toBe('{"version":1}');
      expect(mockStorage.has('http://localhost/world/world.json')).toBe(true);

      // 2. Offline: network throws
      // @ts-expect-error test mock
      globalThis.fetch = async () => {
        throw new Error('Network failure: offline');
      };

      const offlineText = await fetchCachedText('http://localhost/world/world.json');
      expect(offlineText).toBe('{"version":1}');
    });
  });
});

describe('progress of an encoded response', () => {
  const originalCaches = globalThis.caches;
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.caches = originalCaches;
    globalThis.fetch = originalFetch;
  });

  test('with Content-Encoding the percent counts decoded bytes against the published size', async () => {
    const store = new Map<string, Response>();
    globalThis.caches = {
      open: async () => ({
        match: async (k: string) => store.get(k),
        put: async (k: string, v: Response) => void store.set(k, v),
        keys: async () => [],
      }),
    } as unknown as CacheStorage;
    const chunk = new Uint8Array(100);
    globalThis.fetch = (async () =>
      new Response(
        new ReadableStream({
          start(c) {
            for (let i = 0; i < 4; i++) c.enqueue(chunk);
            c.close();
          },
        }),
        // 40 compressed bytes on the wire, 400 once decoded
        { headers: { 'content-length': '40', 'content-encoding': 'br' } },
      )) as unknown as typeof fetch;
    const seen: number[] = [];
    await resolveCachedAsset('http://localhost/world/a.glb?v=1', p => seen.push(p), 400);
    expect(seen).toEqual([0.25, 0.5, 0.75, 1]);
  });
});
