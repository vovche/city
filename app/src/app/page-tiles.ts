// Downloads tiles and has them packed by the workers. The first ones are asked for as soon as the
// list of tiles is known, long before the renderer can show anything.
import type { BuiltPage } from '../render/city/page-build';
import { createPageClient } from '../render/city/page-client';
import type { TileVariant, WorldChunk } from '../render/world';
import { tileBounds } from './page-policy';

/** Two tiles are built at the same time on machines that have the threads for it. */
const MANY_THREADS = 6;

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
): PageTiles {
  const byId = new Map(chunks.map(chunk => [chunk.id, chunk]));
  const workers = navigator.hardwareConcurrency >= MANY_THREADS ? 2 : 1;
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
