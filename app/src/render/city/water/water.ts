// Brings the water of the town to life: gives the shaders the map of its shores and its ripples.
import type { TerrainGrid } from '../../../drive/city-collision';
import type { HeightfieldMeta } from '../../city-heightfield';
import type { CityRenderer } from '../city-renderer';
import type { BuiltPage } from '../page-build';
import { createFloaters } from './floaters';
import { createRings, type Wader } from './rings';
import { bakeRipples } from './ripples';
import { createShoreMap } from './shore-map';
import { createShorePlants } from './shore-plants';
import type { TreeTops } from './tree-tops';
import type { WaterReply, WaterRequest } from './water-worker';

export interface WaterOptions {
  renderer: CityRenderer;
  meta: HeightfieldMeta;
  /** Root of the map package. */
  root: string;
  /** File of the plants, which the water mirrors. */
  plants: string;
  /** Heights of the same plants if the forest has already read them. */
  tops?: Promise<TreeTops | null>;
  /** Bare ground; called once, with the first tile. */
  terrain(): TerrainGrid | null;
  /** False where nothing can grow: roads, bridges, paths. */
  canGrow(x: number, z: number): boolean;
  /** Who stands or drives in the water now. */
  wader(): Wader | null;
  onProblem(message: string): void;
}

export interface CityWater {
  /** Tells of a tile that is shown. */
  tile(id: string, tile: BuiltPage | null): void;
  dispose(): void;
}

export function createCityWater(options: WaterOptions): CityWater {
  const { renderer, meta } = options;
  const { context } = renderer;
  const { gl, raw } = context;
  const ripples = raw(() => bakeRipples(gl));
  const map = createShoreMap(context, meta.size);
  renderer.setMap('uRipples', ripples);
  renderer.setMap('uShoreMap', map.texture);

  const closing = new AbortController();
  const { signal } = closing;
  const plants = createShorePlants(
    context,
    [meta.x0, meta.z0],
    options.canGrow,
    options.onProblem,
    signal,
  );
  const floaters = createFloaters(context);
  renderer.add(floaters);
  renderer.add(plants);
  renderer.add(createRings(context, options.wader));

  const worker = new Worker(new URL('./water-worker.ts', import.meta.url), { type: 'module' });
  const ask = (request: WaterRequest): void => worker.postMessage(request);
  worker.onmessage = ({ data }: MessageEvent<WaterReply>) => {
    // A reply already queued when the context died can arrive after it was restored.
    if (signal.aborted) return;
    if (data.kind === 'problem') options.onProblem(data.message);
    else if (data.kind === 'plants') {
      plants.set(data.patches);
      floaters.set(data.patches);
    } else map.put(data);
  };
  worker.onerror = () => {
    if (!signal.aborted) options.onProblem('Не вдалося підготувати воду');
  };
  let started = false;
  // Forward the buffer once, after start. Even a failed or disabled forest must unblock the shore.
  function sendTops(tops: TreeTops | null): void {
    if (signal.aborted) return;
    worker.postMessage(
      { kind: 'tops', tops } satisfies WaterRequest,
      tops ? [tops.buffer as ArrayBuffer] : [],
    );
  }

  return {
    tile(id, tile) {
      if (signal.aborted || !tile || !(tile.water || tile.heights)) return;
      if (!started) {
        const terrain = options.terrain();
        if (!terrain) return;
        started = true;
        ask({ kind: 'start', root: options.root, terrain, plants: options.plants });
        if (options.tops) void options.tops.then(sendTops, () => sendTops(null));
        else sendTops(null);
      }
      ask({
        kind: 'tile',
        id,
        water: tile.water,
        heights: tile.heights,
        exact: tile.page.variant === 'near',
      });
    },
    dispose() {
      if (signal.aborted) return;
      closing.abort();
      worker.terminate();
      map.dispose();
      gl.deleteTexture(ripples);
    },
  };
}
