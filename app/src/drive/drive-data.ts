// The one download of drive.json (5 MB of text) for the ground, the traffic and the yard trees.
import { withHeights } from './terrain-file';

/** Keyed by URL. The parsed object is shared: whoever reads it must not change it. */
const loading = new Map<string, Promise<unknown>>();

/**
 * The parsed file, not validated. A failed download is forgotten, so the next caller tries again.
 * The file has no version in its address: `no-cache` makes the browser ask whether it changed.
 */
export function loadDriveData(url: string): Promise<unknown> {
  const known = loading.get(url);
  if (known) return known;
  const started = fetchJson(url);
  loading.set(url, started);
  started.catch(() => {
    if (loading.get(url) === started) loading.delete(url);
  });
  return started;
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`drive.json: HTTP ${response.status}`);
  return withHeights(url, await response.json());
}
