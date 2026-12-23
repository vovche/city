// The city hour (`?time=`): lights and lit windows come from lighting.setEvening, night sky and
// fog from the existing city grade; dusk has no grade of its own, so its sky is painted here.
import type { Material } from '@babylonjs/core/Materials/material';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';
import { getCitySkyState, toneMapDisplay, type Rgb } from '../city-sky';
import { updateCityViewNaturalLook } from '../city-view';
import type { Lighting } from '../lighting';
import type { Mood } from './model-material';

export type CityTime = Mood;

export const CITY_DUSK = {
  hazeInput: [0.55, 0.4, 0.42] as Rgb,
  zenith: [0.17, 0.2, 0.42] as Rgb,
  cloudLight: [0.96, 0.62, 0.44] as Rgb,
  cloudShadow: [0.34, 0.27, 0.4] as Rgb,
  coverage: 0.75,
  waterDeepGreen: [0.16, 0.15, 0.14] as Rgb,
  waterDeepBlue: [0.13, 0.15, 0.22] as Rgb,
};

/**
 * Tree crowns are PBR (linear lighting), so the lights that make the gamma-space city readable
 * would leave them glowing next to it; their share is cut per material.
 */
export const CITY_FOLIAGE_LIGHT = {
  dusk: { direct: 0.4, environment: 0.7 },
  night: { direct: 0.2, environment: 0.5 },
};
const FOLIAGE_MATERIAL = /^tree_(foliage|sprig)_/;
const foliageTimes = new WeakMap<Scene, 'dusk' | 'night'>();

function dimFoliage(material: Material, time: 'dusk' | 'night'): void {
  if (!(material instanceof PBRMaterial) || !FOLIAGE_MATERIAL.test(material.name)) return;
  material.directIntensity = CITY_FOLIAGE_LIGHT[time].direct;
  material.environmentIntensity = CITY_FOLIAGE_LIGHT[time].environment;
}

/** Covers crowns that exist now and those that stream in later. */
function applyFoliageTime(scene: Scene, time: 'dusk' | 'night'): void {
  if (!foliageTimes.has(scene)) {
    // Notified after the constructor, so the PBR field defaults are already in place.
    scene.onNewMaterialAddedObservable.add(material =>
      dimFoliage(material, foliageTimes.get(scene)!),
    );
  }
  foliageTimes.set(scene, time);
  for (const material of scene.materials) dimFoliage(material, time);
}

/** Idempotent; call again after anything that re-applies the city grade. Day changes nothing. */
export function applyCityTime(scene: Scene, lighting: Lighting, time: CityTime): void {
  if (time === 'day') return;
  lighting.setEvening(time);
  applyFoliageTime(scene, time);
  const sky = time === 'dusk' ? getCitySkyState(scene) : undefined;
  if (!sky) return;
  const { exposure, contrast } = scene.imageProcessingConfiguration;
  sky.horizon = sky.graded
    ? toneMapDisplay(CITY_DUSK.hazeInput, exposure, contrast)
    : CITY_DUSK.hazeInput;
  sky.fogColor = sky.graded ? CITY_DUSK.hazeInput : sky.horizon;
  sky.zenith = CITY_DUSK.zenith;
  sky.cloudLight = CITY_DUSK.cloudLight;
  sky.cloudShadow = CITY_DUSK.cloudShadow;
  sky.coverage = CITY_DUSK.coverage;
  sky.waterHorizon = sky.fogColor;
  sky.waterZenith = CITY_DUSK.zenith;
  sky.waterDeepGreen = CITY_DUSK.waterDeepGreen;
  sky.waterDeepBlue = CITY_DUSK.waterDeepBlue;
  scene.fogColor = new Color3(...sky.fogColor);
  scene.clearColor = new Color4(...sky.horizon, 1);
  updateCityViewNaturalLook(scene);
}
