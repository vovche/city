// The town as pages: asks the workers for tiles, shows them, and keeps the ground under the
// player and the list of loaded tiles in step. Replaces the world of meshes.
import type { CityRenderer } from '../render/city/city-renderer';
import { GROUND_KIND, kindAt, type GroundKind } from '../render/city/ground-kinds';
import type { BuiltPage } from '../render/city/page-build';
import type { Quality } from '../render/quality-levels';
import type { LoadedWorld, TileVariant, WorldSource } from '../render/world';
import type { CityStreamerOptions } from './city-streamer';
import type { PageTiles } from './page-tiles';
import type { Session } from './session';

/** The GPU has the corners and triangles; the main thread must not keep megabytes per tile. */
const NOTHING = new ArrayBuffer(0);

/**
 * Hears of every tile that is shown, with everything the worker found in it except its corners and
 * triangles, and of its end.
 */
export type TileListener = (id: string, tile: BuiltPage | null) => void;

export interface PageCity {
  readonly renderer: CityRenderer;
  /** The level its shaders and pictures were made for. */
  readonly quality: Quality;
  /** Tiles that are worth asking for at the same time: one waits for each free worker. */
  readonly parallel: number;
  /** Calls `listener` for the tiles that are there already, then for every change. */
  onTile(listener: TileListener, when?: 'after-ground'): void;
  /** The terrain from drive.json is available to layers that need it. */
  groundReady(): void;
  /** What covers the ground at a place; `none` where no detailed tile is shown. */
  kindAt(x: number, z: number): GroundKind;
  load: CityStreamerOptions['load'];
  unload(id: string): void;
  dispose(): void;
}

/** The world object of the game without any mesh in it. */
export function createPageWorld(source: WorldSource): LoadedWorld {
  return {
    json: source.json,
    hash: source.hash,
    staticMeshes: [],
    outdoorMeshes: [],
    outdoorRevision: 0,
    meshRevision: 0,
    reconfigure: change => change(),
    pendingChunks: (source.chunks ?? []).map(({ id }) => id),
    chunkMeshes: new Map(),
    chunkVariants: new Map(),
    registerChunkMeshes: () => undefined,
    loadChunk: () => Promise.resolve(null),
    unloadChunk: () => false,
  };
}

export function createPageCity(
  s: Session,
  world: LoadedWorld,
  tiles: PageTiles,
  renderer: CityRenderer,
): PageCity {
  const pending = new Set(world.pendingChunks);
  const shown = new Map<string, BuiltPage>();
  const listeners: TileListener[] = [];
  const waitingForGround: TileListener[] = [];

  function onTile(listener: TileListener, when?: 'after-ground'): void {
    if (when === 'after-ground' && !s.collision) {
      waitingForGround.push(listener);
      return;
    }
    listeners.push(listener);
    for (const [id, tile] of shown) listener(id, tile);
  }

  function remember(id: string, variant: TileVariant | null): void {
    if (variant) {
      world.chunkVariants.set(id, variant);
      pending.delete(id);
    } else {
      world.chunkVariants.delete(id);
      pending.add(id);
    }
    world.pendingChunks = [...pending];
    world.meshRevision++;
  }

  function tell(id: string, tile: BuiltPage | null): void {
    if (tile) shown.set(id, tile);
    else shown.delete(id);
    for (const listener of listeners) listener(id, tile);
  }

  /** Everything besides the picture, in the same breath as the picture. */
  function install(id: string, variant: TileVariant, built: BuiltPage): void {
    const before = s.surfaceIndex.removeTile(id);
    const after = s.surfaceIndex.installPreparedTile!(id, built.ground);
    s.water?.installPreparedTile!(id, built.water);
    if (before) s.parkedCars?.refreshBounds(before);
    if (after) s.parkedCars?.refreshBounds(after);
    remember(id, variant);
    tell(id, built);
  }

  return {
    renderer,
    parallel: tiles.workers + 1,
    quality: s.quality.get(),
    onTile,
    groundReady() {
      for (const listener of waitingForGround.splice(0)) onTile(listener);
    },
    kindAt(x, z) {
      for (const { kinds } of shown.values()) {
        const kind = kinds ? kindAt(kinds, x, z) : GROUND_KIND.none;
        if (kind !== GROUND_KIND.none) return kind;
      }
      return GROUND_KIND.none;
    },
    async load(id, variant, isCurrent) {
      let built;
      try {
        built = await tiles.fetch(id, variant);
      } catch (error) {
        if (s.contextLost) return 'superseded';
        console.warn(`tile ${id}: ${error instanceof Error ? error.message : String(error)}`);
        return false;
      }
      if (!built) return false;
      if (!isCurrent()) return 'superseded';
      const { page } = built;
      const told = { ...built, page: { ...page, vertices: NOTHING, indices: NOTHING } };
      const shownNow = await renderer.put(page, isCurrent, () => install(id, variant, told));
      return shownNow || 'superseded';
    },
    unload(id) {
      renderer.remove(id);
      s.water?.removeTile(id);
      s.parkedCars?.refreshBounds(s.surfaceIndex.removeTile(id));
      remember(id, null);
      tell(id, null);
    },
    dispose() {
      waitingForGround.length = 0;
      listeners.length = 0;
      tiles.dispose();
      renderer.dispose();
    },
  };
}
