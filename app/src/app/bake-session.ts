// Vite dev only: swaps a locally baked map revision into the running editor session.
import { connectBake, finishSwap } from '../build/bake-client';
import { createCityCollision } from '../drive/city-collision';
import { hideBakedParkedCars } from '../drive/parked-mask';
import { createWaterField } from '../drive/water-field';
import { applyClassicLook } from '../render/classic-look';
import { usesHighQuality } from '../render/quality-levels';
import { warmupMaterialsIncremental } from '../render/warmup';
import type { LoadedWorld, WorldSource } from '../render/world';
import type { BuildMode } from '../build/editor-types';
import { attachParkedCars, registerLoadedTiles } from './city-ground';
import { startPedestrians, startTraffic } from './city-life';
import type { CityStreamer } from './city-streamer';
import { stageChangedCitySurfaces } from './city-surfaces';
import { CITY_ROOT, cityShadowCasters, type Session } from './session';
import { createHeroes, warmupBudgetMs } from './streaming';

export function connectBakeSession(
  s: Session,
  mode: BuildMode,
  loaded: LoadedWorld,
  source: WorldSource,
  streamer: CityStreamer,
): void {
  if (!s.water) {
    s.water = createWaterField();
    registerLoadedTiles(s);
  }
  s.editor = connectBake(mode, {
    world: loaded,
    source,
    streamer,
    look: s.zp,
    tourServices: () => ({
      water: s.water,
      ground: s.surfaceIndex,
      obstacles: s.crossings?.obstacles,
      near: s.nearProbe,
    }),
    prepare(next, surface, changed) {
      // All mesh reads, graph indexing and hero configuration can still reject a bad package
      // here without invalidating a single live probe or obstacle.
      const collision = createCityCollision(surface, s.nearProbe);
      const installProbes = stageChangedCitySurfaces(changed, s.surfaceIndex, s.water);
      const nextHeroes = createHeroes(s, loaded, next);
      return nextCrossings => {
        const retired = [s.traffic, s.parkedCars, s.pedestrians, s.heroes, s.crossings];
        s.traffic = null;
        s.parkedCars = null;
        s.pedestrians = null;
        s.heroes = nextHeroes;
        s.crossings = nextCrossings;
        ++s.crossingGeneration;
        s.worldSource = next;
        s.cityRoot = next.cityRoot ?? CITY_ROOT;
        s.surface = surface;
        s.streetLocator = null;
        s.collision = collision;
        s.walker = null;
        s.parkedMask = null;
        installProbes();
        // The new source and collision data now agree. Decoration failures are independent and
        // never roll the HUD back onto a retired city.
        for (const item of retired) finishSwap(() => item?.dispose());
        finishSwap(() => s.drive?.setObstacles(nextCrossings?.obstacles ?? null));
        finishSwap(() => applyClassicLook(s.scene, loaded));
        for (const { id, meshes } of changed) {
          finishSwap(() => hideBakedParkedCars(meshes));
          finishSwap(() => s.zp.onChunkMeshes(loaded, meshes, id));
          finishSwap(() => loaded.registerChunkMeshes(id, meshes));
          if (usesHighQuality(s.quality.get()))
            finishSwap(() => s.lighting.setShadows(true, meshes, cityShadowCasters()));
        }
        finishSwap(() => attachParkedCars(s));
        finishSwap(() => startTraffic(s));
        finishSwap(() => startPedestrians(s));
        void warmupMaterialsIncremental(
          s.scene,
          changed.flatMap(change => change.meshes),
          warmupBudgetMs(s),
        ).catch(error => console.warn(error));
      };
    },
  });
}
