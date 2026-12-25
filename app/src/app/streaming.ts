// Radius streaming of the city around whatever the player looks from, and the lazy hero models.
import { createNearProbe } from '../drive/drive';
import { SCHOOL_HERO_ID } from '../drive/helicopter-site';
import { HeroLodManager } from '../render/hero-lod';
import type { LoadedWorld, WorldSource } from '../render/world';
import { CityStreamer, type CityStreamerOptions } from './city-streamer';
import { createCityHeroPrepare, createCityTileLoader } from './city-tile';
import type { Session } from './session';
import { cityStreamTuning, streamFocusXZ } from './stream-policy';

/** Per-frame material compile budget while a city tile streams in, ms. */
const WARMUP_BUDGET_MS = 5;
/** The same budget while moving fast: the next frames matter more than the last materials. */
const WARMUP_BUDGET_FAST_MS = 2;
/** Above this speed (m/s) streamed tiles warm up in the shorter slices. */
const WARMUP_FAST_SPEED_MPS = 8;

/** Shorter warmup slices while moving fast keep turns and braking responsive. */
export function warmupBudgetMs(s: Session): number {
  let speed = 0;
  if (s.heliActive && s.helicopter) speed = Math.abs(s.helicopter.pose().speed);
  else if (s.driveActive && s.drive) speed = Math.abs(s.drive.pose().speed);
  else if (!s.walk) speed = s.free.getSpeed();
  return speed > WARMUP_FAST_SPEED_MPS ? WARMUP_BUDGET_FAST_MS : WARMUP_BUDGET_MS;
}

/** What the stream follows: the editor's target, the respawn place, the car, the camera or the walker. */
function streamPosition(s: Session): { x: number; z: number } | undefined {
  if (s.editor) return s.editor.position();
  if (s.respawnFocus) return s.respawnFocus;
  if (s.heliActive && s.helicopter) {
    const { x, z } = s.helicopter.pose();
    return { x, z };
  }
  if (s.driveActive && s.drive) {
    const { x, z } = s.drive.pose();
    return { x, z };
  }
  if (!s.walk) return streamFocusXZ(s.free.get());
  if (s.schoolActive && s.current) return s.current;
  return s.walker?.get();
}

/** Each map revision owns its own URLs and cancels outstanding imports on disposal. */
export function createHeroes(
  s: Session,
  loaded: LoadedWorld,
  source: WorldSource,
): HeroLodManager | null {
  const heroes = source.heroes?.filter(hero => hero.id !== SCHOOL_HERO_ID) ?? [];
  if (!heroes.length) return null;
  return new HeroLodManager(s.scene, heroes, {
    getWorld: () => s.world,
    getPosition: () => streamPosition(s),
    onProblem: s.problem,
    prepare: createCityHeroPrepare(s.scene, loaded, () => warmupBudgetMs(s)),
  });
}

/** Keeps the tiles around the player in memory; `onComplete` fires when the first ring is in. */
export function startStreaming(
  s: Session,
  loaded: LoadedWorld,
  source: WorldSource,
  onComplete: () => void,
  pages?: Pick<CityStreamerOptions, 'load' | 'unload'>,
): CityStreamer {
  const chunks = source.chunks ?? [];
  const getTuning = () => cityStreamTuning(s.params, s.quality.get(), s.quality.viewDistance());
  const streamer = new CityStreamer({
    tiles: chunks.map(({ id, centre, farUrl }) => ({ id, centre, hasFar: farUrl !== undefined })),
    initialLoaded: loaded.chunkVariants,
    getPosition: () => streamPosition(s),
    load: createCityTileLoader({
      scene: s.scene,
      loaded,
      surfaceIndex: s.surfaceIndex,
      warmupBudgetMs: () => warmupBudgetMs(s),
      quality: () => s.quality.get(),
      treesActive: () => s.zp.state().mode !== 'off',
      onChunkMeshes: (meshes, id) => s.zp.onChunkMeshes(loaded, meshes, id),
      drive: () => ({
        waterField: s.water,
        parkedCars: s.parkedCars,
        parkedMask: s.parkedMask,
      }),
    }),
    unload: id => {
      s.water?.removeTile(id);
      s.parkedCars?.refreshBounds(s.surfaceIndex.removeTile(id));
      loaded.unloadChunk(id);
    },
    ...(pages && { load: pages.load, unload: pages.unload }),
    tuning: getTuning(),
    getTuning,
    stepM: chunks.reduce(
      (widest, { bounds }) => (bounds ? Math.max(widest, bounds[2] - bounds[0]) : widest),
      0,
    ),
    onComplete,
    onProblem: s.problem,
    getLastFrameMs: () => s.lastFrameMs,
  });
  s.streamer = streamer;
  s.nearProbe = createNearProbe(chunks, loaded.chunkVariants);
  s.collision?.setNearProbe(s.nearProbe);
  s.drive?.setNearProbe(s.nearProbe);
  streamer.start();
  if (!pages) s.heroes = createHeroes(s, loaded, source);
  return streamer;
}
