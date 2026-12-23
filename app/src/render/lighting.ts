import { CascadedShadowGenerator } from '@babylonjs/core/Lights/Shadows/cascadedShadowGenerator';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { MultiMaterial } from '@babylonjs/core/Materials/multiMaterial';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';
import { CITY_GRADE, setCityGradeNight } from './classic-look';
import { usesHighQuality, type Quality } from './quality-levels';
import { setWindowNight } from './window-plugin';

/** Flat ground, sky and overlay meshes: they receive shadows but must never cast them. */
const FLAT_GROUND_NAME =
  /^(road_|sidewalk$|terrain|ground_|green_|path($|_)|shoulder_|water$|asphalt_plain|yard_asphalt|horizon|city-sky)/i;
const GROUND_TAG = /\[ground:([a-z-]+)\]/i;

/**
 * Tree crowns (the OSM exporter's `tree_canopy_*` materials and meshes): solid cone/card
 * geometry carrying roughly half the city's triangles. Their real-time shadows read as dark
 * cones on the ground and cost a shadow draw per cascade per canopy mesh, so crowns receive
 * shadows but never cast them. Trunks (`tree_trunk`, `tree_birch`) still cast. Photo-card
 * crowns carry the `foliage_tree` material (W4 trees) and count as crowns too, while new
 * volumetric ThinInstance trees stamp `metadata.volumetricTree` and always cast.
 */
const TREE_CANOPY_MATERIAL = /^(tree_canopy|foliage_tree)/;
const TREE_CANOPY_MESH = /tree_canopy|foliage_tree/;

function matchesFlatGroundName(name: string): boolean {
  if (FLAT_GROUND_NAME.test(name)) return true;
  const match = GROUND_TAG.exec(name);
  return match !== null && match[1]!.toLowerCase() !== 'none';
}

/** True for flat ground, overlay, sky and water meshes, checking mesh and materials alike. */
export function isFlatGroundMesh(mesh: AbstractMesh): boolean {
  if (matchesFlatGroundName(mesh.name ?? '')) return true;
  const material = mesh.material;
  if (!material) return false;
  if (material instanceof MultiMaterial) {
    return material.subMaterials.some(sub => sub !== null && matchesFlatGroundName(sub.name ?? ''));
  }
  return matchesFlatGroundName(material.name ?? '');
}

/** True for meshes that carry a tree crown: they receive shadows but must not cast them. */
export function isTreeCanopyMesh(mesh: AbstractMesh): boolean {
  // New volumetric trees are thin-instanced crowns that should cast; their metadata overrides
  // any legacy name/material pattern they may share with the old cone cards.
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

/** Shadow-casting city meshes: flat ground overlays and legacy tree crowns are excluded. */
export function filterCityShadowCasters(meshes: readonly AbstractMesh[]): AbstractMesh[] {
  return meshes.filter(mesh => !isFlatGroundMesh(mesh) && !isTreeCanopyMesh(mesh));
}

interface ShadowProfile {
  mapSize: number;
  numCascades: number;
  shadowMaxZ: number;
  filteringQuality: number;
  bias: number;
  normalBias: number;
  cascadeBlendPercentage: number;
}

const SHADOW_PROFILES: Record<'medium' | 'high', ShadowProfile> = {
  medium: {
    mapSize: 1024,
    numCascades: 2,
    shadowMaxZ: 140,
    filteringQuality: CascadedShadowGenerator.QUALITY_LOW,
    bias: 0.0005,
    normalBias: 0.045,
    cascadeBlendPercentage: 0.1,
  },
  high: {
    mapSize: 2048,
    numCascades: 3,
    shadowMaxZ: 180,
    filteringQuality: CascadedShadowGenerator.QUALITY_MEDIUM,
    bias: 0.0003,
    normalBias: 0.035,
    cascadeBlendPercentage: 0.12,
  },
};

function shadowProfileFor(quality: Quality): ShadowProfile {
  return usesHighQuality(quality) ? SHADOW_PROFILES.high : SHADOW_PROFILES.medium;
}

/**
 * City evening lights. Surfaces are StandardMaterial (gamma-space lighting), and the ACES grade
 * crushes their dark end to black, so the graded values are far higher than the ungraded (`low`)
 * ones for the same look.
 */
const CITY_EVENING_LIGHT = {
  dusk: {
    graded: { hemisphere: 0.72, sun: 0.9 },
    ungraded: { hemisphere: 0.55, sun: 0.7 },
    sunHeightScale: 0.45,
  },
  night: {
    graded: { hemisphere: 0.75, sun: 0.25 },
    ungraded: { hemisphere: 0.45, sun: 0.15 },
  },
};
const SHADOW_MOVE_DISTANCE_M = 1.5;
const SHADOW_MOVE_YAW_RAD = 0.05;

export interface Lighting {
  hemi: HemisphericLight;
  sun: DirectionalLight;
  /** Night: dim blue moonlight. */
  setNight(night: boolean): void;
  /**
   * City evening (`?time=`): night is `setNight(true)` with brighter cold moonlight; dusk is a
   * low warm sun under the day grade with the windows lit. Safe to repeat.
   */
  setEvening(time: 'dusk' | 'night'): void;
  /** Select the CSM profile for a quality level; recreates the generator if the map size changes. */
  setShadowQuality(quality: Quality): void;
  /**
   * Turns cascaded shadows on or off for the given static meshes; meshes added later join the
   * running generator. `casters` limits which meshes write into the map (they still receive);
   * tree crowns (`isTreeCanopyMesh`) never cast, whatever the caller passes.
   */
  setShadows(
    enabled: boolean,
    meshes: readonly AbstractMesh[],
    casters?: readonly AbstractMesh[],
  ): void;
  /**
   * Drops meshes from the running generator: they stop receiving shadows and stop casting them.
   * Called when radius streaming unloads a tile; safe with no generator and with unknown meshes.
   */
  removeShadows(meshes: readonly AbstractMesh[]): void;
  /**
   * ZP-style static shadow cache: re-render once when the camera or world changes, every
   * frame (high) or every second frame (medium) while dynamic actors move, and never while idle.
   */
  updateShadowCache(
    cameraPos: Vector3,
    cameraYaw: number,
    dynamicActive: boolean,
    worldRevision: number,
  ): void;
}

export function createLighting(scene: Scene): Lighting {
  // Colours and direction follow the classic look: HemisphereLight 0.85,
  // sun 0.5 positioned at (10,20,8).
  const hemi = new HemisphericLight('hemi', new Vector3(0, 1, 0), scene);
  hemi.diffuse = Color3.White();
  hemi.groundColor = Color3.FromHexString('#8a7a66');
  hemi.intensity = 0.85;
  const sun = new DirectionalLight('sun', new Vector3(-10, -20, -8).normalize(), scene);
  sun.diffuse = Color3.FromHexString('#fff2dd');
  sun.intensity = 0.5;
  sun.shadowMinZ = 1;
  sun.shadowMaxZ = SHADOW_PROFILES.high.shadowMaxZ;
  let generator: CascadedShadowGenerator | null = null;
  let shadowQuality: Quality = 'high';
  /** meshes already registered with the current generator, so a later chunk adds only its own */
  let registered = new Set<AbstractMesh>();
  let shadowFrame = 0;
  let lastShadowAnchor: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    revision: number;
  } | null = null;

  const applyShadowProfile = (profile: ShadowProfile): void => {
    sun.shadowMinZ = 1;
    sun.shadowMaxZ = profile.shadowMaxZ;
    if (!generator) return;
    generator.bias = profile.bias;
    generator.normalBias = profile.normalBias;
    generator.shadowMaxZ = profile.shadowMaxZ;
    generator.cascadeBlendPercentage = profile.cascadeBlendPercentage;
    generator.filteringQuality = profile.filteringQuality;
  };

  const createShadowGenerator = (): CascadedShadowGenerator => {
    const profile = shadowProfileFor(shadowQuality);
    const created = new CascadedShadowGenerator(profile.mapSize, sun);
    created.numCascades = profile.numCascades;
    created.lambda = 0.8;
    created.stabilizeCascades = true;
    created.bias = profile.bias;
    created.normalBias = profile.normalBias;
    created.shadowMaxZ = profile.shadowMaxZ;
    created.cascadeBlendPercentage = profile.cascadeBlendPercentage;
    created.filteringQuality = profile.filteringQuality;
    created.freezeShadowCastersBoundingInfo = true;
    if (typeof created.setTransparencyShadow === 'function') created.setTransparencyShadow(true);
    sun.shadowMinZ = 1;
    sun.shadowMaxZ = profile.shadowMaxZ;
    return created;
  };

  const setShadowQuality = (quality: Quality): void => {
    shadowQuality = quality;
    const profile = shadowProfileFor(quality);
    if (!generator) {
      sun.shadowMaxZ = profile.shadowMaxZ;
      return;
    }
    if (generator.mapSize !== profile.mapSize) {
      const casters = [...registered];
      generator.dispose();
      generator = null;
      registered = new Set();
      generator = createShadowGenerator();
      for (const mesh of casters) {
        if (registered.has(mesh) || isTreeCanopyMesh(mesh) || mesh.isDisposed?.()) continue;
        registered.add(mesh);
        generator.addShadowCaster(mesh);
      }
      generator.freezeShadowCastersBoundingInfo = true;
      lastShadowAnchor = null;
      return;
    }
    applyShadowProfile(profile);
  };

  const updateShadowCache = (
    cameraPos: Vector3,
    cameraYaw: number,
    dynamicActive: boolean,
    worldRevision: number,
  ): void => {
    const shadowMap = generator?.getShadowMap();
    if (!shadowMap) return;
    shadowFrame++;
    const anchor = lastShadowAnchor;
    const dx = anchor ? cameraPos.x - anchor.x : 0;
    const dy = anchor ? cameraPos.y - anchor.y : 0;
    const dz = anchor ? cameraPos.z - anchor.z : 0;
    const moved =
      anchor === null ||
      dx * dx + dy * dy + dz * dz >= SHADOW_MOVE_DISTANCE_M * SHADOW_MOVE_DISTANCE_M ||
      Math.abs(cameraYaw - anchor.yaw) >= SHADOW_MOVE_YAW_RAD ||
      worldRevision !== anchor.revision;
    if (moved) {
      if (shadowMap.refreshRate !== RenderTargetTexture.REFRESHRATE_RENDER_ONCE) {
        shadowMap.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
      }
      shadowMap.resetRefreshCounter();
      lastShadowAnchor = {
        x: cameraPos.x,
        y: cameraPos.y,
        z: cameraPos.z,
        yaw: cameraYaw,
        revision: worldRevision,
      };
      return;
    }
    if (dynamicActive) {
      const rate = usesHighQuality(shadowQuality)
        ? RenderTargetTexture.REFRESHRATE_RENDER_ONEVERYFRAME
        : RenderTargetTexture.REFRESHRATE_RENDER_ONEVERYTWOFRAMES;
      if (shadowMap.refreshRate !== rate) shadowMap.refreshRate = rate;
    } else if (shadowMap.refreshRate !== RenderTargetTexture.REFRESHRATE_RENDER_ONCE) {
      shadowMap.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    }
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
    const levels = CITY_EVENING_LIGHT[time][graded ? 'graded' : 'ungraded'];
    hemi.intensity = levels.hemisphere;
    sun.intensity = levels.sun;
    if (time === 'night') {
      // Cold moonlight, less saturated than the plain night.
      hemi.diffuse = Color3.FromHexString('#8e9fe0');
      hemi.groundColor = Color3.FromHexString('#353a55');
    } else {
      hemi.diffuse = Color3.FromHexString('#b4a8e0');
      hemi.groundColor = Color3.FromHexString('#6b5450');
      sun.diffuse = Color3.FromHexString('#ff9a5c');
      const [x, y, z] = CITY_GRADE.sunDirection;
      const height = y * CITY_EVENING_LIGHT.dusk.sunHeightScale;
      sun.direction.copyFromFloats(x, height, z).normalize();
      setWindowNight(scene, true);
    }
  };

  const setShadows = (
    enabled: boolean,
    meshes: readonly AbstractMesh[],
    casters: readonly AbstractMesh[] = meshes,
  ): void => {
    if (!enabled) {
      generator?.dispose();
      generator = null;
      registered = new Set();
      lastShadowAnchor = null;
      for (const m of meshes) m.receiveShadows = false;
      return;
    }
    if (!CascadedShadowGenerator.IsSupported) return;
    if (!generator && !scene.activeCamera) return;
    if (!generator) {
      generator = createShadowGenerator();
      registered = new Set();
    }
    for (const m of meshes) if (!registered.has(m)) m.receiveShadows = true;
    let added = false;
    for (const m of casters) {
      if (registered.has(m) || isTreeCanopyMesh(m)) continue;
      registered.add(m);
      generator.addShadowCaster(m);
      added = true;
    }
    if (added) {
      // Refresh the frozen caster bounds for the newly added meshes and mark the map dirty.
      generator.freezeShadowCastersBoundingInfo = true;
      lastShadowAnchor = null;
    }
  };

  const removeShadows = (meshes: readonly AbstractMesh[]): void => {
    for (const m of meshes) {
      registered.delete(m);
      m.receiveShadows = false;
      generator?.removeShadowCaster(m);
    }
    if (meshes.length > 0 && generator) {
      generator.freezeShadowCastersBoundingInfo = true;
      lastShadowAnchor = null;
    }
  };
  return {
    hemi,
    sun,
    setNight,
    setEvening,
    setShadowQuality,
    setShadows,
    removeShadows,
    updateShadowCache,
  };
}
