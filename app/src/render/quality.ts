import type { Engine } from '@babylonjs/core/Engines/engine';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';
import { setCityGradeAllowed } from './classic-look';
import type { Lighting } from './lighting';
import {
  CITY_LINEAR_FOG_START_FRACTION,
  CITY_MAX_Z_M,
  CITY_VIEW_DISTANCE_M,
  QUALITY_SETTINGS,
  type Quality,
} from './quality-levels';
import type { LoadedWorld } from './world';

export interface QualityControl {
  get(): Quality;
  set(q: Quality): void;
  /**
   * How far the city is drawn, m: outdoor culling and tile streaming both derive their cutoff
   * from it.
   */
  viewDistance(): number;
}

/** Switches quality in place: resolution, fog, shadows and texture filtering. No scene reload. */
export function createQualityControl(
  engine: Engine,
  scene: Scene,
  lighting: Lighting,
  getWorld: () => LoadedWorld | null,
  initial: Quality,
  /** Optional limit on shadow casters. */
  shadowCasters?: (meshes: readonly AbstractMesh[]) => readonly AbstractMesh[],
  /** Optional notification fired after the quality has been fully applied. */
  onQualityChange?: (quality: Quality) => void,
): QualityControl {
  let current: Quality = initial;
  const viewDistance = (): number => CITY_VIEW_DISTANCE_M[current];
  const apply = (): void => {
    const s = QUALITY_SETTINGS[current];
    engine.setHardwareScalingLevel(s.scaling(window.devicePixelRatio));
    const world = getWorld();
    // fogEnd is the view distance outdoor culling cuts at (×1.2). On low the city grade is off
    // and this end is also the linear fog end, started part-way out so nearby streets stay
    // clear. On medium/high the grade's exponential haze does the fading.
    const view = CITY_VIEW_DISTANCE_M[current];
    scene.fogStart = view * CITY_LINEAR_FOG_START_FRACTION;
    scene.fogEnd = view;
    for (const camera of scene.cameras) camera.maxZ = CITY_MAX_Z_M;
    for (const t of scene.textures) t.anisotropicFilteringLevel = s.anisotropy;
    // the city grade (tone mapping, haze, sky) is a quality feature: classic look on `low`
    setCityGradeAllowed(scene, current !== 'low', world ? c => world.reconfigure(c) : undefined);
    if (typeof lighting.setShadowQuality === 'function') lighting.setShadowQuality(current);
    if (world) {
      world.reconfigure(() =>
        lighting.setShadows(
          s.shadows,
          world.staticMeshes,
          shadowCasters?.(world.staticMeshes) ?? world.staticMeshes,
        ),
      );
    }
    onQualityChange?.(current);
  };
  return {
    get: () => current,
    set(q) {
      current = q;
      apply();
    },
    viewDistance,
  };
}
