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
  /** The light is a third of the day's: a longer exposure keeps the shaded streets readable. */
  exposure: 2,
  contrast: 0.9,
  hazeInput: [0.465, 0.37, 0.42] as Rgb,
  zenith: [0.16, 0.2, 0.45] as Rgb,
  cloudLight: [1, 0.66, 0.46] as Rgb,
  cloudShadow: [0.4, 0.32, 0.47] as Rgb,
  coverage: 0.75,
  sunHaze: [0.34, 0.1, -0.12] as Rgb,
  sunGlow: [1, 0.62, 0.3] as Rgb,
  sunDisc: 0.9,
  waterDeepGreen: [0.16, 0.15, 0.14] as Rgb,
  waterDeepBlue: [0.13, 0.15, 0.22] as Rgb,
};

/**
 * Tree crowns are PBR (linear lighting), so the lights that make the gamma-space city right leave
 * them too dark by day and glowing in the evening; their share is set per material.
 */
export const CITY_FOLIAGE_LIGHT = {
  day: { direct: 1.05, environment: 0.85 },
  dusk: { direct: 0.4, environment: 0.7 },
  night: { direct: 0.2, environment: 0.5 },
};
const FOLIAGE_MATERIAL = /^tree_(foliage|sprig)_/;
const foliageTimes = new WeakMap<Scene, CityTime>();

function lightFoliage(material: Material, time: CityTime): void {
  if (!(material instanceof PBRMaterial) || !FOLIAGE_MATERIAL.test(material.name)) return;
  material.directIntensity = CITY_FOLIAGE_LIGHT[time].direct;
  material.environmentIntensity = CITY_FOLIAGE_LIGHT[time].environment;
}

/** Covers crowns that exist now and those that stream in later. */
function applyFoliageTime(scene: Scene, time: CityTime): void {
  if (!foliageTimes.has(scene)) {
    // Notified after the constructor, so the PBR field defaults are already in place.
    scene.onNewMaterialAddedObservable.add(material =>
      lightFoliage(material, foliageTimes.get(scene)!),
    );
  }
  foliageTimes.set(scene, time);
  for (const material of scene.materials) lightFoliage(material, time);
}

/** Idempotent; call again after anything that re-applies the city grade. Day keeps its lights. */
export function applyCityTime(scene: Scene, lighting: Lighting, time: CityTime): void {
  applyFoliageTime(scene, time);
  if (time === 'day') return;
  lighting.setEvening(time);
  const sky = time === 'dusk' ? getCitySkyState(scene) : undefined;
  if (!sky) return;
  const { exposure, contrast } = CITY_DUSK;
  if (sky.graded) {
    scene.imageProcessingConfiguration.exposure = exposure;
    scene.imageProcessingConfiguration.contrast = contrast;
  }
  sky.horizon = sky.graded
    ? toneMapDisplay(CITY_DUSK.hazeInput, exposure, contrast)
    : CITY_DUSK.hazeInput;
  sky.fogColor = sky.graded ? CITY_DUSK.hazeInput : sky.horizon;
  sky.zenith = CITY_DUSK.zenith;
  sky.cloudLight = CITY_DUSK.cloudLight;
  sky.cloudShadow = CITY_DUSK.cloudShadow;
  sky.coverage = CITY_DUSK.coverage;
  sky.sunHaze = CITY_DUSK.sunHaze;
  sky.sunGlow = CITY_DUSK.sunGlow;
  sky.sunDisc = CITY_DUSK.sunDisc;
  sky.waterHorizon = sky.fogColor;
  sky.waterZenith = CITY_DUSK.zenith;
  sky.waterDeepGreen = CITY_DUSK.waterDeepGreen;
  sky.waterDeepBlue = CITY_DUSK.waterDeepBlue;
  scene.fogColor = new Color3(...sky.fogColor);
  scene.clearColor = new Color4(...sky.horizon, 1);
  updateCityViewNaturalLook(scene);
}
