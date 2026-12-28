import {
  createStreetLocator,
  type StreetLocator,
  type StreetSource,
} from '../drive/street-locator';
import { corridorAtlas, inOkhtyrkaMap } from './corridor-navigation';

// A boosted free camera can cross the last kilometre in nine seconds, off any mapped route.
const PRELOAD_M = 1000;
const RETRY_MS = 5000;
const TIMEOUT_MS = 30_000;

export type CorridorStreetData = Record<string, NonNullable<StreetSource['streets']>>;

export function createCorridorStreets(
  request = (url: URL) => fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) }),
  now = () => performance.now(),
) {
  let locator: StreetLocator | undefined;
  let loading: Promise<void> | undefined;
  let retryAt = 0;

  async function load() {
    const response = await request(new URL('./corridor-streets.json', import.meta.url));
    if (!response.ok) throw new Error(`corridor-streets.json: HTTP ${response.status}`);
    const data = (await response.json()) as CorridorStreetData;
    const streets = Object.keys(corridorAtlas).flatMap(name => {
      const rows = data[name];
      if (!Array.isArray(rows)) throw new Error(`Missing streets for ${name}`);
      return rows;
    });
    locator = createStreetLocator({ streets });
  }

  return {
    preload(x: number, z: number) {
      if (inOkhtyrkaMap(x, z, PRELOAD_M) || now() < retryAt) return;
      return (loading ??= load().catch(() => {
        loading = undefined;
        retryAt = now() + RETRY_MS;
      }));
    },
    // The HUD always reads the current pose, even if the player moved during the download.
    nearest(x: number, z: number): string | null {
      return locator?.nearest(x, z) ?? null;
    },
  };
}

export const corridorStreets = createCorridorStreets();
