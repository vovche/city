// Classic shading in Babylon: PBR materials become StandardMaterials lit in sRGB space.
//
// three.js r128 has no colour management: sRGB numbers are multiplied by light and
// written as-is. Babylon loads the GLB as PBRMaterial (linear lighting, sRGB output), which washes
// colours out. Converting once with gamma-space albedo and image processing off matches classic
// within a few 8-bit steps.
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { classicSurfaces } from './classic-surfaces';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import type { Observer } from '@babylonjs/core/Misc/observable';
import { Scene } from '@babylonjs/core/scene';
import { registerFacadePlugin } from './facade-plugin';
import { registerRoofPlugin } from './roof-plugin';
import { registerGroundPlugin } from './ground-plugin';
import type { LoadedChunk, LoadedWorld } from './world';
import {
  CITY_FULL_SUN,
  CITY_SKY,
  advanceCitySky,
  configureCitySky,
  ensureCitySky,
  getCitySkyState,
  type CitySkyState,
} from './city-sky';
import { updateCityViewNaturalLook } from './city-view';

/** The OSM city's exporter id; only this world gets the facade plugin (fixtures keep the plain look). */
const OKHTYRKA_EXPORTER_PREFIX = 'osm-okhtyrka';

/** Baked grass clumps live under this node prefix (see hideBakedGrassClumps). */
const VEGETATION_MESH_PREFIX = 'static/vegetation/';
/**
 * City grade preset, grown out of tools/realism-lab/main.ts (mode `grade`): ACES tone curve,
 * exposure and contrast. The night contrast below 1 lifts the shade: streets stay readable by
 * moonlight. Haze inputs are working-space colours; the horizon the sky
 * and clear colour use is their tone-mapped output (city-sky.ts).
 */
export const CITY_GRADE = {
  exposure: 2.1,
  contrast: 1.1,
  nightExposure: 1.9,
  nightContrast: 0.94,
  hazeColor: CITY_SKY.day.hazeInput,
  nightHazeColor: CITY_SKY.night.hazeInput,
  /** exponential-squared haze: 1 - exp(-K^2) of fog at the view distance, ground level */
  fogRangeK: 1.8,
  /** density falls with camera height (m) so touch-fly at 250-600 m keeps the city readable */
  hazeScaleHeightM: 3000,
  /** never thinner than this fraction: the far edge must still dissolve into the horizon */
  minHazeFactor: 0.65,
  /**
   * Sun and sky light of the graded city. StandardMaterial clamps their sum at 1: a brighter
   * pair paints every lit surface the same and looks flat, so the brightness comes from exposure.
   */
  sunIntensity: CITY_FULL_SUN,
  hemiIntensity: 0.78,
  sunColor: '#ffe9c4',
  skyColor: '#cfe2ff',
  groundColor: '#a89a88',
  /** towards the ground, unnormalised: about 35° above the horizon */
  sunDirection: [-10, -9.5, -8],
} as const;

interface CityGradeState {
  /** world is the OSM city */
  city: boolean;
  /** quality level allows grading (off on `low`) */
  allowed: boolean;
  night: boolean;
  /** grade (tone mapping + EXP2 haze) is active; the sky dome itself runs on every preset */
  active: boolean;
  frameObserver: Observer<Scene> | null;
}
const gradeStates = new WeakMap<Scene, CityGradeState>();

function gradeState(scene: Scene): CityGradeState {
  let state = gradeStates.get(scene);
  if (!state) {
    state = { city: false, allowed: true, night: false, active: false, frameObserver: null };
    gradeStates.set(scene, state);
  }
  return state;
}

/** True while the city grade (tone mapping, haze) is applied to this scene. */
export function isCityGraded(scene: Scene): boolean {
  return gradeStates.get(scene)?.active === true;
}

/** Sky/haze palette currently applied to the city (for water uniforms and tests). */
export function citySkyState(scene: Scene): CitySkyState | undefined {
  return gradeStates.get(scene)?.city ? getCitySkyState(scene) : undefined;
}

/** EXP2 haze density for a camera at `heightM`: K / viewDistance, thinner with altitude. */
export function hazeDensityAt(heightM: number, viewDistanceM: number): number {
  const altitude = Math.exp(-Math.max(heightM, 0) / CITY_GRADE.hazeScaleHeightM);
  const factor = Math.max(altitude, CITY_GRADE.minHazeFactor);
  return (CITY_GRADE.fogRangeK / Math.max(viewDistanceM, 1)) * factor;
}

/** Re-applies the city look: grade, fog law, horizon colour and sky palette. */
function applyCityLook(scene: Scene, state: CityGradeState): void {
  if (!state.city) return;
  const graded = state.allowed;
  const exposure = state.night ? CITY_GRADE.nightExposure : CITY_GRADE.exposure;
  const contrast = state.night ? CITY_GRADE.nightContrast : CITY_GRADE.contrast;
  const ipc = scene.imageProcessingConfiguration;
  ipc.isEnabled = graded;
  ipc.toneMappingEnabled = graded;
  if (graded) {
    ipc.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
    ipc.exposure = exposure;
    ipc.contrast = contrast;
  }
  const sky = configureCitySky(scene, { graded, night: state.night, exposure, contrast });
  state.active = graded;
  scene.fogMode = graded ? Scene.FOGMODE_EXP2 : Scene.FOGMODE_LINEAR;
  scene.fogColor = new Color3(sky.fogColor[0], sky.fogColor[1], sky.fogColor[2]);
  scene.clearColor = new Color4(sky.horizon[0], sky.horizon[1], sky.horizon[2], 1);
  updateCityViewNaturalLook(scene);
  if (graded) {
    const view = scene.fogEnd > 1 ? scene.fogEnd : 3000;
    scene.fogDensity = hazeDensityAt(scene.activeCamera?.globalPosition.y ?? 0, view);
  }
  if (!state.frameObserver) {
    state.frameObserver = scene.onBeforeRenderObservable.add(() => {
      const current = gradeState(scene);
      if (!current.city) return;
      const cameraY = scene.activeCamera?.globalPosition.y ?? 0;
      if (current.allowed) {
        const view = scene.fogEnd > 1 ? scene.fogEnd : 3000;
        scene.fogDensity = hazeDensityAt(cameraY, view);
      }
      advanceCitySky(scene);
      // The dome is built on the first frame, not inside the material swap / reconfigure.
      const skyMesh = ensureCitySky(scene);
      if (!skyMesh.isEnabled()) skyMesh.setEnabled(true);
    });
  }
}

/**
 * Quality switch for the city grade: off on `low` (classic look), on otherwise. Tone mapping and
 * fog mode change shader defines, so the caller passes the world's `reconfigure` when materials
 * are frozen. The sky dome (with clouds) and the fog-matched horizon stay on for every preset.
 */
export function setCityGradeAllowed(
  scene: Scene,
  allowed: boolean,
  reconfigure?: (change: () => void) => void,
): void {
  const state = gradeState(scene);
  if (state.allowed !== allowed) {
    state.allowed = allowed;
    if (state.city) {
      if (reconfigure) reconfigure(() => applyCityLook(scene, state));
      else applyCityLook(scene, state);
    }
  }
}

/** Day/night values of the grade (called from lighting.setNight); a no-op for other worlds. */
export function setCityGradeNight(scene: Scene, night: boolean): void {
  const state = gradeState(scene);
  if (state.night !== night) {
    state.night = night;
    if (state.city) applyCityLook(scene, state);
  }
}

/** PBR materials that already have their classic twin; a repeated call (a later chunk) converts only new ones. */
const convertedMaterials = new WeakSet<PBRMaterial>();

/**
 * Classic's baked grass clumps fade out between 18 and 28 m (214-vegetation.js onBeforeCompile).
 * The static export loses that shader and draws full-height clumps at every distance, so the
 * overview sees tufts classic hides. Clumps are vertex-coloured with no albedo texture.
 */
function hideBakedGrassClumps(meshes: Scene['meshes']): void {
  for (const mesh of meshes) {
    if (!mesh.name?.startsWith(VEGETATION_MESH_PREFIX)) continue;
    const material = mesh.material;
    if (!(material instanceof PBRMaterial) || material.albedoTexture) continue;
    if (!mesh.isVerticesDataPresent(VertexBuffer.ColorKind)) continue;
    mesh.isVisible = false;
  }
}

/**
 * Swaps every PBR material for a classic-lit StandardMaterial. Idempotent: called again after a later chunk
 * arrived, it converts only the materials that came with it.
 */
export function applyClassicLook(
  scene: Scene,
  world: Pick<LoadedWorld, 'reconfigure'> & Partial<Pick<LoadedWorld, 'json'>>,
  added?: Pick<LoadedChunk, 'meshes'>,
): void {
  const isCity = world.json?.source?.exporter?.startsWith(OKHTYRKA_EXPORTER_PREFIX) === true;
  const tile = isCity ? added : undefined;
  const meshes = tile?.meshes ?? scene.meshes;
  const skinned = new Set<unknown>();
  const local = new Set<PBRMaterial>();
  for (const mesh of meshes) {
    if (mesh.skeleton) skinned.add(mesh.material);
    if (tile && mesh.material instanceof PBRMaterial) local.add(mesh.material);
  }
  const candidates: Scene['materials'] = tile ? [...local] : scene.materials;
  const pending = candidates.filter(
    (m): m is PBRMaterial =>
      m instanceof PBRMaterial &&
      !convertedMaterials.has(m) &&
      !skinned.has(m) &&
      (m as { metadata?: { volumetricTree?: unknown } }).metadata?.volumetricTree !== true,
  );
  const initCity = isCity && !gradeState(scene).city;
  if (!pending.length && !initCity) return;
  if (isCity) {
    registerFacadePlugin();
    registerRoofPlugin();
    registerGroundPlugin();
  }
  const convert = () => {
    if (initCity) {
      const state = gradeState(scene);
      state.city = true;
      applyCityLook(scene, state);
    } else if (!isCity) scene.imageProcessingConfiguration.isEnabled = false;
    hideBakedGrassClumps(meshes);
    const converted = classicSurfaces(scene, pending, isCity, meshes);
    for (const original of pending) convertedMaterials.add(original);
    for (const mesh of meshes) {
      const current = mesh.material;
      if (!(current instanceof PBRMaterial)) continue;
      const standard = converted.get(current);
      if (standard) mesh.material = standard;
    }
  };
  // Registration adopts the tile's final surfaces after lightmaps and batching.
  if (tile) convert();
  else world.reconfigure(convert, { keepFrozen: true });
}
