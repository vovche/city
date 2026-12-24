// Keeps the survey of the tiles around the player, one request at a time.
import type { WorldChunk } from '../world';
import type { GroundSurvey } from './ground-survey';
import type { SurveyReply, SurveyRequest } from './survey-worker';

type Bounds = readonly [number, number, number, number];
/** A tile is dropped when it is this many times farther away than the plants reach. */
const KEEP = 4;
/** Half a tile, for a package without rectangles in its manifest, m. */
const HALF_TILE_M = 460;

export const boundsOfTile = ({ bounds, centre: [x, z] }: WorldChunk): Bounds =>
  bounds ?? [x - HALF_TILE_M, z - HALF_TILE_M, x + HALF_TILE_M, z + HALF_TILE_M];

export const distanceToTile = ([x0, z0, x1, z1]: Bounds, x: number, z: number): number =>
  Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));

export interface SurveyClient {
  readonly surveys: ReadonlyMap<string, GroundSurvey>;
  /** Asks for what is missing around a place; call it now and then. */
  follow(x: number, z: number): void;
  dispose(): void;
}

export function createSurveyClient(
  tiles: readonly WorldChunk[],
  reachM: number,
  onChange: (bounds: Bounds) => void,
): SurveyClient {
  const places = tiles.map(tile => ({ tile, bounds: boundsOfTile(tile) }));
  const surveys = new Map<string, GroundSurvey>();
  const refused = new Set<string>();
  const worker = new Worker(new URL('./survey-worker.ts', import.meta.url), { type: 'module' });
  let asked: string | null = null;

  worker.onmessage = ({ data }: MessageEvent<SurveyReply>) => {
    asked = null;
    if ('error' in data) {
      refused.add(data.id);
      console.warn(`plants of tile ${data.id}: ${data.error}`);
      return;
    }
    surveys.set(data.id, data.survey);
    const place = places.find(({ tile }) => tile.id === data.id);
    if (place) onChange(place.bounds);
  };
  worker.onerror = () => {
    if (asked) refused.add(asked);
    asked = null;
  };

  return {
    surveys,
    follow(x, z) {
      let best: (typeof places)[number] | null = null;
      let nearest = reachM;
      for (const place of places) {
        const distance = distanceToTile(place.bounds, x, z);
        const { id } = place.tile;
        if (distance > reachM * KEEP) surveys.delete(id);
        else if (distance < nearest && !surveys.has(id) && !refused.has(id)) {
          best = place;
          nearest = distance;
        }
      }
      if (!best || asked) return;
      const { tile, bounds } = best;
      asked = tile.id;
      worker.postMessage({
        id: tile.id,
        url: tile.glbUrl,
        bytes: tile.glbBytes,
        bounds,
      } satisfies SurveyRequest);
    },
    dispose: () => worker.terminate(),
  };
}
