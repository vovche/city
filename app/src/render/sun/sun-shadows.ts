// When the sun shadow map is drawn again: its size per quality, the ground under the viewer and
// the signs that the city around changed.
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import type { Scene } from '@babylonjs/core/scene';
import { heightfieldGroundAt } from '../city-heightfield';
import { canSampleDepth } from '../depth-sampling';
import type { Quality } from '../quality-levels';
import { createSunMap, sunMapState, type SunMap } from './sun-map';
import type { SunViewSize, Vec3 } from './sun-view';

/** `low` keeps the height map shadows only: phones have no room for another texture. */
export const SUN_MAP_SIZE: Record<Quality, SunViewSize | null> = {
  low: null,
  medium: { radiusM: 110, mapSize: 2048 },
  high: { radiusM: 150, mapSize: 4096 },
};
/** The map follows the viewer in steps of this share of its reach. */
const STEP_SHARE = 0.12;
/** How often the casters are compared with those on the map, frames. */
const RECHECK_FRAMES = 30;
/** Above this height the map grows with the height, so a flight sees shadows further out, m. */
const GROW_FROM_M = 60;
const MAX_GROWTH = 4;
/** A map given up lives on until the city is compiled without it, frames. */
const RETIRE_FRAMES = 600;

/** Scale of the map for a viewer `heightM` above the ground: 1, 2 or 4. */
export function sunMapGrowth(heightM: number): number {
  let growth = 1;
  while (growth < MAX_GROWTH && heightM > GROW_FROM_M * growth) growth *= 2;
  return growth;
}

export interface SunShadows {
  /** Returns true when surfaces must be compiled again: the map appeared or went away. */
  setQuality(quality: Quality): boolean;
  /** Call before the frame is drawn. */
  update(eye: Vec3): void;
  /** Times the map was drawn, for tests and measurements. */
  redraws(): number;
  dispose(): void;
}

export function createSunShadows(scene: Scene, sun: DirectionalLight): SunShadows {
  let size: SunViewSize | null = null;
  let map: SunMap | null = null;
  let retiring: { map: SunMap; frames: number } | null = null;
  let drawn: { x: number; z: number; growth: number; sunX: number; sunY: number } | null = null;
  let frame = 0;
  let redraws = 0;
  const centre = { x: 0, y: 0, z: 0 };
  const toSun = { x: 0, y: 1, z: 0 };

  // A restored context has the textures back, but empty: the height map serves until a new drawing.
  const restored = scene.getEngine().onContextRestoredObservable.add(() => {
    drawn = null;
    const state = sunMapState(scene);
    if (state) state.radiusM = 0;
  });

  const drop = (): void => {
    map?.dispose();
    map = null;
    drawn = null;
    retiring?.map.dispose();
    retiring = null;
  };

  return {
    setQuality(quality) {
      const next = canSampleDepth(scene.getEngine()) ? SUN_MAP_SIZE[quality] : null;
      if (next === size) return false;
      const appeared = (next === null) !== (size === null);
      const old = map;
      if (old && !next) {
        // A sampler of depth comparisons without its texture would drop the draw.
        map = null;
        old.retire();
        retiring = { map: old, frames: RETIRE_FRAMES };
      }
      if (next) drop();
      size = next;
      if (size) map = createSunMap(scene, size);
      return appeared;
    },
    update(eye) {
      if (retiring && --retiring.frames <= 0) {
        retiring.map.dispose();
        retiring = null;
      }
      if (!map || !size || !map.ready()) return;
      if (map.busy()) {
        map.advance();
        return;
      }
      const ground = heightfieldGroundAt(scene, eye.x, eye.z) ?? eye.y;
      const growth = sunMapGrowth(eye.y - ground);
      const step = size.radiusM * growth * STEP_SHARE;
      const { x, y, z } = sun.direction;
      const still =
        drawn !== null &&
        drawn.growth === growth &&
        drawn.sunX === x &&
        drawn.sunY === y &&
        Math.hypot(eye.x - drawn.x, eye.z - drawn.z) < step;
      if (still && (++frame % RECHECK_FRAMES !== 0 || !map.outdated())) return;
      centre.x = eye.x;
      centre.y = ground;
      centre.z = eye.z;
      toSun.x = -x;
      toSun.y = -y;
      toSun.z = -z;
      map.begin(centre, toSun, growth);
      map.advance();
      drawn = { x: eye.x, z: eye.z, growth, sunX: x, sunY: y };
      redraws++;
    },
    redraws: () => redraws,
    dispose() {
      scene.getEngine().onContextRestoredObservable.remove(restored);
      drop();
    },
  };
}
