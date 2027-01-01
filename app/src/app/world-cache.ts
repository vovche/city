/**
 * Client-side caching and cache invalidation for world assets (GLB model, zones index, world manifest).
 *
 * Uses Cache Storage API (`window.caches`) to store responses keyed by versioned URLs (`?v=<worldHash>`).
 * When a map hash changes, outdated entries are automatically pruned.
 * If Cache Storage is unavailable (e.g. non-secure contexts or unit test runners), operations degrade
 * cleanly to direct network requests.
 */

export const BELL_WORLD_CACHE = 'bell-world-v1';

export interface CachedAsset {
  url: string;
  dispose?: () => void;
}

/** A non-2xx answer for an asset; `status` lets callers tell a missing file (4xx) from a flaky network. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly url: string,
  ) {
    super(`HTTP ${status} for ${url}`);
    this.name = 'HttpError';
  }
}

export function isCacheStorageAvailable(): boolean {
  return typeof globalThis.caches !== 'undefined';
}

/**
 * Removes cached assets whose version query parameter (`?v=...`) does not match the active world hash.
 * This ensures stale 18 MB models from previous releases are evicted from device storage.
 */
export async function pruneWorldCache(
  activeHash: string,
  /** Folders whose files have versions of their own. */
  keep: readonly string[] = [],
): Promise<number> {
  if (!isCacheStorageAvailable()) return 0;
  try {
    const cache = await globalThis.caches.open(BELL_WORLD_CACHE);
    const requests = await cache.keys();
    let pruned = 0;
    for (const req of requests) {
      try {
        const parsed = new URL(req.url, globalThis.location?.origin ?? 'http://localhost');
        const v = parsed.searchParams.get('v');
        if (keep.some(folder => parsed.pathname.startsWith(folder))) continue;
        if (v !== null && v !== activeHash) {
          await cache.delete(req);
          pruned++;
        }
      } catch {
        // ignore unparseable request URLs
      }
    }
    return pruned;
  } catch {
    return 0;
  }
}

/**
 * Resolves a model URL from local Cache Storage if present (returning a Blob URL),
 * or fetches it from the network with progress reporting and caches it.
 */
export async function resolveCachedAsset(
  url: string,
  onProgress?: (fraction: number) => void,
  /** Size of the file after decoding. Needed for real percentages when the host sends it Brotli/gzip-encoded. */
  expectedBytes?: number | null,
): Promise<CachedAsset> {
  const blob = await resolveCachedBlob(url, onProgress, expectedBytes);
  if (!blob) return { url };
  try {
    const objectUrl = URL.createObjectURL(blob);
    return { url: objectUrl, dispose: () => URL.revokeObjectURL(objectUrl) };
  } catch {
    return { url };
  }
}

/** A Blob stays readable after a transfer to the decoder detaches its ArrayBuffer. */
export async function resolveCachedBlob(
  url: string,
  onProgress?: (fraction: number) => void,
  expectedBytes?: number | null,
): Promise<Blob | null> {
  if (
    !isCacheStorageAvailable() ||
    url.startsWith('blob:') ||
    url.startsWith('data:') ||
    (import.meta.env?.DEV && url.startsWith('/__bell-dev/'))
  ) {
    return null;
  }

  try {
    const cache = await globalThis.caches.open(BELL_WORLD_CACHE);
    const cached = await cache.match(url);
    if (cached) {
      const blob = await cached.blob();
      onProgress?.(1);
      return blob;
    }

    const res = await fetch(url);
    // Falling back to the bare URL would make the importer request the same missing file again.
    if (!res.ok) throw new HttpError(res.status, url);

    // With Content-Encoding the header counts compressed bytes but the stream yields decoded ones.
    const encoded = res.headers.has('content-encoding');
    const contentLength = encoded
      ? (expectedBytes ?? 0)
      : Number(res.headers.get('content-length') ?? 0) || (expectedBytes ?? 0);
    let blob: Blob;

    if (res.body && contentLength > 0) {
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let loaded = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        loaded += value.byteLength;
        if (onProgress) onProgress(Math.min(1, loaded / contentLength));
      }
      blob = new Blob(chunks as unknown as BlobPart[], {
        type: res.headers.get('content-type') || 'model/gltf-binary',
      });
    } else {
      blob = await res.blob();
      onProgress?.(1);
    }

    try {
      const headers = new Headers();
      const contentType = res.headers.get('content-type') || 'model/gltf-binary';
      headers.set('content-type', contentType);
      headers.set('content-length', String(blob.size));
      await cache.put(url, new Response(blob, { status: 200, headers }));
    } catch (err) {
      console.warn('bell: failed to store asset in cache', err);
    }

    return blob;
  } catch (err) {
    if (err instanceof HttpError) throw err;
    console.warn('bell: world cache error, falling back to direct url', err);
    return null;
  }
}

/**
 * Fetch a JSON or text resource with local cache fallback (used for `zones.json`).
 */
export async function fetchCached(url: string, init?: RequestInit): Promise<Response> {
  if (!isCacheStorageAvailable()) {
    return fetch(url, init);
  }

  try {
    const cache = await globalThis.caches.open(BELL_WORLD_CACHE);
    const cached = await cache.match(url);
    if (cached) {
      return cached;
    }

    const res = await fetch(url, init);
    if (res.ok) {
      try {
        await cache.put(url, res.clone());
      } catch (err) {
        console.warn('bell: failed to put into cache', err);
      }
    }
    return res;
  } catch {
    return fetch(url, init);
  }
}

/**
 * Fetches `world.json` with HTTP revalidation (`cache: 'no-cache'`).
 * Updates the local cache copy if network succeeds, or falls back to the cached copy if offline.
 */
export async function fetchCachedText(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { cache: 'no-cache', priority: 'high' });
    if (res.ok) {
      const text = await res.text();
      if (text.trimStart().startsWith('{')) {
        if (isCacheStorageAvailable()) {
          try {
            const cache = await globalThis.caches.open(BELL_WORLD_CACHE);
            await cache.put(
              url,
              new Response(text, {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
              }),
            );
          } catch {
            // cache put error non-fatal
          }
        }
        return text;
      }
    }
  } catch {
    // Network failed or offline: fall through to cache
  }

  if (isCacheStorageAvailable()) {
    try {
      const cache = await globalThis.caches.open(BELL_WORLD_CACHE);
      const matched = await cache.match(url);
      if (matched) {
        const text = await matched.text();
        return text.trimStart().startsWith('{') ? text : null;
      }
    } catch {
      // ignore
    }
  }

  return null;
}
