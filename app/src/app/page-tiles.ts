// Downloads tiles and has them packed by the workers. The first ones are asked for as soon as the
// list of tiles is known, long before the renderer can show anything.
import type { BuiltPage } from '../render/city/page-build';
import { createPageClient } from '../render/city/page-client';
import type { MachineTier } from '../render/pace/machine-tier';
import type { TileVariant, WorldChunk } from '../render/world';
import { tileBounds } from './page-policy';

const TWO_WORKER_THREADS = 6;
const THREE_WORKER_THREADS = 10;

/** Leave room for rendering and simulation while the workers pack tiles. */
export function pageWorkerCount(tier: MachineTier, threads = 0): number {
  if (tier.name === 'desktop' && threads >= THREE_WORKER_THREADS) return 3;
  return threads >= TWO_WORKER_THREADS ? 2 : 1;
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
