import { bindCitySurface, addSleeperAxes } from './okh-art/surface-plugin';
import { cityArt } from './okh-art/textures';
import { SITE_PREFIX } from './okh-art/names';
import { Material } from '@babylonjs/core/Materials/material';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';
import { isWaterMaterialName, waterMaterialFor } from './water-plugin';
import { classifyMaterial } from './layer-families';
import { buildNewMaterials } from './new-materials';

/**
 * Classic's premium lawn is a MeshPhongMaterial with an environment mix (216-high-surfaces.js:
 * reflectivity 0.055), which the GLB cannot carry. Raw PBR sampling measures 1.25 darker than the
 * same texture in classic, so the baked lawn is lifted by that factor.
 */
const CLASSIC_LAWN_MATERIAL_NAME = 'colour-ffffff-62';
const CLASSIC_LAWN_TEXTURE_LEVEL = 1.25;
function toClassicMaterial(
  scene: Scene,
  material: PBRMaterial,
  staticLights: boolean,
): StandardMaterial {
  const standard = new StandardMaterial(material.name, scene);
  // Match the later tile light budget before the first shader bind, never on a pool hit.
  if (staticLights)
    standard.maxSimultaneousLights = Math.max(standard.maxSimultaneousLights, scene.lights.length);
  standard.diffuseColor = material.albedoColor.toGammaSpace();
  standard.specularColor = Color3.Black();
  // Emissive surfaces (lab ceiling diffusers, neon signs) must keep glowing: StandardMaterial has
  // no separate intensity, so the PBR emissive colour is scaled by emissiveIntensity here.
  standard.emissiveColor = material.emissiveColor
    .toGammaSpace()
    .scale(material.emissiveIntensity ?? 1);
  if (material.emissiveTexture) standard.emissiveTexture = material.emissiveTexture;
  standard.ambientColor = Color3.Black();
  if (material.albedoTexture) {
    standard.diffuseTexture = material.albedoTexture;
    if (material.transparencyMode === Material.MATERIAL_ALPHABLEND)
      standard.useAlphaFromDiffuseTexture = true;
  }
  standard.zOffset = material.zOffset;
  standard.zOffsetUnits = material.zOffsetUnits;
  standard.alpha = material.alpha;
  standard.bumpTexture = material.bumpTexture;
  standard.backFaceCulling = material.backFaceCulling;
  standard.twoSidedLighting = material.twoSidedLighting;
  standard.transparencyMode = material.transparencyMode;
  // The exporter writes alphaTest as glTF alphaMode MASK; the loader turns it into ALPHATEST.
  if (material.transparencyMode === Material.MATERIAL_ALPHATEST) {
    standard.useAlphaFromDiffuseTexture = true;
    standard.alphaCutOff = material.alphaCutOff;
  }
  return standard;
}

/** Names matter for plugins, visibility, masking and the editor palette. */
function keyOf(m: PBRMaterial): string {
  return JSON.stringify([
    m.name,
    m.albedoColor.r,
    m.albedoColor.g,
    m.albedoColor.b,
    m.emissiveColor.r,
    m.emissiveColor.g,
    m.emissiveColor.b,
    m.emissiveIntensity,
    m.albedoTexture?.uniqueId,
    m.bumpTexture?.uniqueId,
    m.emissiveTexture?.uniqueId,
    m.zOffset,
    m.zOffsetUnits,
    m.alpha,
    m.alphaCutOff,
    m.transparencyMode,
    m.backFaceCulling,
    m.twoSidedLighting,
  ]);
}

/** Same material in every tile: one instance, so that its meshes are drawn in one run. */
const SHARED_LAYERS: ReadonlySet<string | null> = new Set([
  'buildings',
  'fences',
  'roads',
  'ground',
  'props',
  'rail',
]);
const STATIC_PREFIX = 'static/okhtyrka/';
/** Parts of the art models are as static as the rest of their tile and use its materials. */
const isSitePart = (mesh: AbstractMesh): boolean => mesh.name.startsWith(SITE_PREFIX);

const surfaces = new WeakMap<Scene, Map<string, StandardMaterial>>();

/** One live owner vetoes the source. Baked hero LODs are static but never pooled. */
function staticMaterials(meshes: Scene['meshes'], pending: readonly PBRMaterial[]) {
  const candidates = new Map<Material, { seen: boolean; share: boolean; staticLights: boolean }>();
  for (const m of pending) {
    if (m.animations?.length || isWaterMaterialName(m.name)) continue;
    const layer = classifyMaterial(m.name);
    if (layer === 'trees' || layer === 'cars' || layer === 'people') continue;
    candidates.set(m, {
      seen: false,
      share: SHARED_LAYERS.has(layer),
      staticLights: !m.bumpTexture,
    });
  }
  for (const mesh of meshes) {
    const m = mesh.material;
    if (!m) continue;
    const candidate = candidates.get(m);
    if (!candidate) continue;
    const hero = /^hero_lod_.+/.test(mesh.name);
    if (
      (!hero && mesh.name !== STATIC_PREFIX + m.name && !isSitePart(mesh)) ||
      mesh.skeleton ||
      mesh.morphTargetManager ||
      mesh.animations?.length
    ) {
      candidates.delete(m);
      continue;
    }
    candidate.seen = true;
    if (hero) candidate.share = false;
  }
  return candidates;
}

function pooled(scene: Scene, source: PBRMaterial, staticLights: boolean): StandardMaterial {
  let pool = surfaces.get(scene);
  if (!pool) {
    pool = new Map();
    surfaces.set(scene, pool);
  }
  const key = keyOf(source);
  const known = pool.get(key);
  if (known) return known;
  const standard = toClassicMaterial(scene, source, staticLights);
  pool.set(key, standard);
  standard.onDisposeObservable.addOnce(() => pool.delete(key));
  return standard;
}

export function classicSurfaces(
  scene: Scene,
  pending: readonly PBRMaterial[],
  isCity: boolean,
  meshes = scene.meshes,
): Map<PBRMaterial, StandardMaterial> {
  const converted = new Map<PBRMaterial, StandardMaterial>();
  const candidates = isCity ? staticMaterials(meshes, pending) : null;
  for (const m of pending) {
    if (isWaterMaterialName(m.name)) {
      converted.set(m, waterMaterialFor(scene));
      continue;
    }
    const texture = m.albedoTexture;
    if (!texture) continue;
    // Raw sRGB texels multiply light exactly as in three r128. An atlas may already have users.
    if (texture.gammaSpace) texture.gammaSpace = false;
    if (m.name === CLASSIC_LAWN_MATERIAL_NAME && texture.level !== CLASSIC_LAWN_TEXTURE_LEVEL)
      texture.level = CLASSIC_LAWN_TEXTURE_LEVEL;
    if (
      !texture.hasAlpha &&
      (m.transparencyMode === Material.MATERIAL_ALPHATEST ||
        m.transparencyMode === Material.MATERIAL_ALPHABLEND)
    )
      texture.hasAlpha = true;
  }
  buildNewMaterials(scene, () => {
    for (const m of pending) {
      if (converted.has(m)) continue;
      const candidate = candidates?.get(m);
      const staticLights = !!candidate?.seen && candidate.staticLights;
      converted.set(
        m,
        candidate?.seen && candidate.share
          ? pooled(scene, m, staticLights)
          : toClassicMaterial(scene, m, staticLights),
      );
    }
  });
  if (isCity && cityArt(scene)) {
    for (const standard of converted.values()) bindCitySurface(standard);
    for (const mesh of meshes)
      if (mesh.material?.name === 'rail_sleeper' && converted.has(mesh.material as PBRMaterial))
        addSleeperAxes(mesh);
  }
  return converted;
}
