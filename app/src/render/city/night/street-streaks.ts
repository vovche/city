// Chooses the lights whose streaks are seen and keeps them up to date: street lamps near the viewer
// and the lamps of the cars.
import { FRAME } from '../../light/frame-block';
import type { Scene } from '@babylonjs/core/scene';
import type { CityContext } from '../city-layer';
import type { CarLights } from './car-lights';
import { LIGHT_KIND, type LightSite } from './light-sites';
import { createStreakLayer } from './streak-layer';
import {
  MOST_STREAKS,
  STREAK_FLOATS,
  STREAK_PLACES,
  STREAK_REACH_M,
  writeStreaks,
  type StreakGround,
  type StreakLight,
} from './streaks';
import { haloOf, HALO_FLOATS } from './town-lights';

/** Cars get at most this many ribbons, two lamps being one light. */
const MOST_OF_CARS = 14;
const CAR_POWER = 0.45;
/** From this height the road is seen from too high for streaks, m. */
const HIGHEST_EYE_M = 40;

export interface StreetStreaks {
  ready(): boolean;
  /** New lamps of the town. */
  setSites(sites: readonly LightSite[]): void;
  /** Call inside `context.raw`; `ahead`: where the camera looks on the map, x and z. */
  update(
    eye: { x: number; y: number; z: number },
    ahead: readonly [number, number],
    cars: CarLights,
    level: number,
  ): void;
  /** Takes every ribbon away. */
  off(): void;
  dispose(): void;
}

export function createStreetStreaks(
  scene: Scene,
  context: CityContext,
  ground: StreakGround,
): StreetStreaks {
  const layer = createStreakLayer(scene, context);
  const corners = new Float32Array(MOST_STREAKS * STREAK_PLACES * 2 * STREAK_FLOATS);
  const lights: StreakLight[] = [];
  let lamps: StreakLight[] = [];

  return {
    ready: layer.ready,
    off: () => layer.set(corners, 0),
    setSites(sites) {
      lamps = sites
        .filter(({ kind }) => kind === LIGHT_KIND.lamp)
        .map(site => ({ x: site.x, y: site.y, z: site.z, colour: haloOf(site.white), power: 1 }));
    },
    update(eye, [aheadX, aheadZ], cars, level) {
      lights.length = 0;
      if (eye.y - ground.heightAt(eye.x, eye.z) > HIGHEST_EYE_M) return layer.set(corners, 0);
      const { halos, haloCount } = cars;
      // Two halos in a row are the two lamps of one end of a car.
      for (let i = 0; i + 1 < haloCount && lights.length < MOST_OF_CARS; i += 2) {
        const a = i * HALO_FLOATS;
        const b = a + HALO_FLOATS;
        const x = (halos[a]! + halos[b]!) / 2;
        const z = (halos[a + 2]! + halos[b + 2]!) / 2;
        if (Math.hypot(x - eye.x, z - eye.z) > STREAK_REACH_M / 2) continue;
        lights.push({
          x,
          y: halos[a + 1]!,
          z,
          colour: [halos[a + 4]!, halos[a + 5]!, halos[a + 6]!],
          power: CAR_POWER * level,
        });
      }
      for (const lamp of lamps) {
        const dx = lamp.x - eye.x;
        const dz = lamp.z - eye.z;
        // The ribbon of a lamp behind the camera is behind it too.
        if (dx * aheadX + dz * aheadZ < 0 || Math.hypot(dx, dz) > STREAK_REACH_M) continue;
        lamp.power = level;
        lights.push(lamp);
      }
      const wet = context.frame.values[FRAME.halo + 3]!;
      layer.set(corners, writeStreaks(lights, lights.length, eye, ground, wet, corners));
    },
    dispose: layer.dispose,
  };
}
