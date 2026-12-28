// Downloads tiles and has them packed by the workers. The first ones are asked for as soon as the
// list of tiles is known, long before the renderer can show anything.
import type { BuiltPage } from '../render/city/page-build';
import { createPageClient } from '../render/city/page-client';
import type { MachineTier } from '../render/pace/machine-tier';
import type { TileVariant, WorldChunk } from '../render/world';
import {
  boxDistance,
  planPages,
  tileBounds,
  type PageFocus,
  type PageReach,
  type PageTile,
} from './page-policy';

const TWO_WORKER_THREADS = 6;
const THREE_WORKER_THREADS = 10;
const DESKTOP_WORKERS = 3;

/** The loading screen waits for every tile within this distance of the player. */
export const START_VIEW_M = 700;
const FIRST_TILES = 6;
/** At most a 3 × 3 neighbourhood, even on packages with smaller tiles. */
const MAX_FIRST_TILES = 9;

/** Leave room for rendering and simulation while the workers pack tiles. */
export function pageWorkerCount(tier: MachineTier, threads = 0): number {
  if (tier.name === 'desktop' && threads >= THREE_WORKER_THREADS) return DESKTOP_WORKERS;
  return threads >= TWO_WORKER_THREADS ? 2 : 1;
}

/** A stationary start ranks tiles by distance. On a three-worker desktop, start all the
 * nearby downloads before the camera can move a visible distant tile ahead of them. */
export function firstPages(
  tiles: readonly PageTile[],
  start: PageFocus,
  reach: PageReach,
  workers: number,
  knownSpawn: boolean,
) {
  const { load } = planPages(tiles, new Map(), start, reach);
  if (!knownSpawn || workers < DESKTOP_WORKERS) return load.slice(0, FIRST_TILES);
  const nearby = tiles.filter(
    ({ bounds }) => boxDistance(bounds, start.x, start.z) <= START_VIEW_M,
  );
  return load.slice(0, Math.min(MAX_FIRST_TILES, Math.max(FIRST_TILES, nearby.length)));
}

export interface PageTiles {
  readonly workers: number;
  /** The packed tile; null when the map has no such tile. */
  fetch(id: string, variant: TileVariant): Promise<BuiltPage> | null;
  /** Starts with these now; the next `fetch` of the same tile gets the result. */
  ahead(tiles: readonly { id: string; variant: TileVariant }[]): void;
  dispose(): void;
}

/** `onDead`: a worker crashed twice on the same tile. */
export function createPageTiles(
  chunks: readonly WorldChunk[],
  onDead: () => void,
  trim: boolean,
  tier: MachineTier,
): PageTiles {
  const byId = new Map(chunks.map(chunk => [chunk.id, chunk]));
  const workers = pageWorkerCount(tier, globalThis.navigator?.hardwareConcurrency);
  const client = createPageClient(workers, onDead);
  const early = new Map<string, Promise<BuiltPage>>();

  function ask(id: string, variant: TileVariant): Promise<BuiltPage> | null {
    const chunk = byId.get(id);
    if (!chunk) return null;
    const far = variant === 'far' && chunk.farUrl !== undefined;
    return client.load({
      id,
      variant,
      trim,
      bounds: tileBounds(chunk),
      url: far ? chunk.farUrl! : chunk.glbUrl,
      bytes: far ? chunk.farBytes : chunk.glbBytes,
    });
  }

  return {
    workers,
    fetch(id, variant) {
      const key = `${id} ${variant}`;
      const started = early.get(key);
      early.delete(key);
      return started ?? ask(id, variant);
    },
    ahead(tiles) {
      for (const { id, variant } of tiles) {
        const started = ask(id, variant);
        if (!started) continue;
        // Whoever takes it hears of a failure; until then it must not count as unheard.
        started.catch(() => undefined);
        early.set(`${id} ${variant}`, started);
      }
    },
    dispose: client.dispose,
  };
}
