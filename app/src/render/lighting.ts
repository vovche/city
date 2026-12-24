import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { MultiMaterial } from '@babylonjs/core/Materials/multiMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';
import { CITY_GRADE, setCityGradeNight } from './classic-look';
import { setWindowNight } from './window-plugin';

/**
 * Tree crowns (the OSM exporter's `tree_canopy_*` materials and meshes): solid cone/card geometry
 * the thin-instanced trees replace. Photo-card crowns carry the `foliage_tree` material (W4 trees)
 * and count as crowns too.
 */
const TREE_CANOPY_MATERIAL = /^(tree_canopy|foliage_tree)/;
const TREE_CANOPY_MESH = /tree_canopy|foliage_tree/;

/** True for meshes that carry an exported tree crown. */
export function isTreeCanopyMesh(mesh: AbstractMesh): boolean {
  // New volumetric trees may share a legacy name; their metadata overrides it.
  const metadata = mesh.metadata as
    { volumetricTree?: unknown; treeCanopy?: unknown } | null | undefined;
  if (metadata?.volumetricTree === true) return false;
  // Outdoor batches stamp merged crowns with this metadata (outdoor-batches.ts); the
  // name/material test alone would miss them because a batch gets a fresh identity.
  if (metadata?.treeCanopy === true) return true;
  if (TREE_CANOPY_MESH.test(mesh.name ?? '')) return true;
  const material = mesh.material;
  if (!material) return false;
  if (material instanceof MultiMaterial) {
    return material.subMaterials.some(
      sub => sub !== null && TREE_CANOPY_MATERIAL.test(sub.name ?? ''),
    );
  }
  return TREE_CANOPY_MATERIAL.test(material.name ?? '');
}

/** The city day while the grade is off (low quality). */
const PLAIN_DAY = {
  sunIntensity: 0.9,
  sunColor: '#fff2dd',
  hemiIntensity: 0.55,
  skyColor: '#ffffff',
  groundColor: '#8a7a66',
  sunDirection: [-10, -20, -8],
} as const;

/**
 * City evening lights. Surfaces are StandardMaterial (gamma-space lighting), and the ACES grade
 * crushes their dark end to black, so the graded values are far higher than the ungraded (`low`)
 * ones for the same look.
 */
const CITY_EVENING_LIGHT = {
  dusk: {
    graded: { hemisphere: 0.95, sun: 0.9 },
    ungraded: { hemisphere: 0.62, sun: 0.7 },
    sunHeightScale: 0.45,
    sky: '#aeb6f0',
    // A bright ground colour lights the walls turned away from the sun: at dusk the whole sky does.
    ground: '#a88a86',
    sunColor: '#ffa05e',
  },
  night: {
    graded: { hemisphere: 0.95, sun: 0.25 },
    ungraded: { hemisphere: 0.5, sun: 0.15 },
    sky: '#8ea3ec',
    ground: '#4a5078',
  },
};

export interface Lighting {
  hemi: HemisphericLight;
  sun: DirectionalLight;
  /** City day: under the grade a warm sun against a cool sky (`CITY_GRADE`), else plain light. */
  setDay(graded: boolean): void;
  /** Night: dim blue moonlight. */
  setNight(night: boolean): void;
  /**
   * City evening (`?time=`): night is `setNight(true)` with brighter cold moonlight; dusk is a
   * low warm sun under a wide pale sky with the windows lit. Safe to repeat.
   */
  setEvening(time: 'dusk' | 'night'): void;
}

export function createLighting(scene: Scene): Lighting {
  // Colours and direction follow the classic look: HemisphereLight 0.85,
  // sun 0.5 positioned at (10,20,8).
  const hemi = new HemisphericLight('hemi', new Vector3(0, 1, 0), scene);
  hemi.diffuse = Color3.White();
  hemi.groundColor = Color3.FromHexString(PLAIN_DAY.groundColor);
  hemi.intensity = 0.85;
  const sun = new DirectionalLight(
    'sun',
    new Vector3(...PLAIN_DAY.sunDirection).normalize(),
    scene,
  );
  sun.diffuse = Color3.FromHexString(PLAIN_DAY.sunColor);
  sun.intensity = 0.5;

  const setDay = (graded: boolean): void => {
    const day = graded ? CITY_GRADE : PLAIN_DAY;
    sun.intensity = day.sunIntensity;
    sun.diffuse = Color3.FromHexString(day.sunColor);
    hemi.intensity = day.hemiIntensity;
    hemi.diffuse = Color3.FromHexString(day.skyColor);
    hemi.groundColor = Color3.FromHexString(day.groundColor);
    const [x, y, z] = day.sunDirection;
    sun.direction.copyFromFloats(x!, y!, z!).normalize();
  };

  const setNight = (night: boolean): void => {
    hemi.intensity = night ? 0.3 : 0.85;
    sun.intensity = night ? 0.1 : 0.5;
    hemi.diffuse = night ? Color3.FromHexString('#7f8cff') : Color3.White();
    hemi.groundColor = Color3.FromHexString(night ? '#2a1646' : '#8a7a66');
    sun.diffuse = Color3.FromHexString(night ? '#9fb2ff' : '#fff2dd');
    setWindowNight(scene, night);
    setCityGradeNight(scene, night);
  };

  const setEvening = (time: 'dusk' | 'night'): void => {
    setNight(time === 'night');
    const graded = scene.imageProcessingConfiguration.toneMappingEnabled;
    const evening = CITY_EVENING_LIGHT[time];
    const levels = evening[graded ? 'graded' : 'ungraded'];
    hemi.intensity = levels.hemisphere;
    sun.intensity = levels.sun;
    hemi.diffuse = Color3.FromHexString(evening.sky);
    hemi.groundColor = Color3.FromHexString(evening.ground);
    if (time === 'dusk') {
      sun.diffuse = Color3.FromHexString(CITY_EVENING_LIGHT.dusk.sunColor);
      const [x, y, z] = CITY_GRADE.sunDirection;
      const height = y * CITY_EVENING_LIGHT.dusk.sunHeightScale;
      sun.direction.copyFromFloats(x, height, z).normalize();
      setWindowNight(scene, true);
    }
  };

  return { hemi, sun, setDay, setNight, setEvening };
}
