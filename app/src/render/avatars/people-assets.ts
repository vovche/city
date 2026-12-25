// The files of public/people, fetched on demand and kept for the whole page.
import { publicUrl } from '../public-url';

export type PeopleAssetLoader = (relativePath: string) => Promise<Uint8Array>;

/** Browser default: static files under public/people/. */
const DEFAULT_BASE = '/people/';
let assetLoader: PeopleAssetLoader | null = null;
const rawCache = new Map<string, Promise<Uint8Array>>();

/** Test seam: route asset reads through a local disk loader instead of fetch. */
export function configurePeopleAssetLoader(loader: PeopleAssetLoader | null): void {
  assetLoader = loader;
  rawCache.clear();
}

/** One file under public/people, cached for the whole page. */
export async function readPeopleFile(relativePath: string): Promise<Uint8Array> {
  const key = relativePath;
  const cached = rawCache.get(key);
  if (cached) return cached;
  const pending = (async () => {
    if (assetLoader) return assetLoader(relativePath);
    const response = await fetch(publicUrl(`${DEFAULT_BASE}${relativePath}`));
    if (!response.ok) throw new Error(`people asset ${relativePath}: HTTP ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
  })();
  rawCache.set(key, pending);
  pending.catch(() => rawCache.delete(key));
  return pending;
}
