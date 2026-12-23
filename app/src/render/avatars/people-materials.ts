// Shared PBR materials for baked MakeHuman bodies and crowd LODs. Materials are
// cached per scene by texture slot (outfit/skin group/hair style) and alpha
// state; per-person colours live in per-mesh vertex colours, so spawning new
// pedestrians never creates materials or triggers scene-wide material work.
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { Appearance } from './appearance';
import { peopleTextureUrl } from './people-assets';
import { fillScalpColors, scalpWeightsForMeshes } from './people-scalp';
import { PEOPLE_VARIANTS, type PeopleCategory, type PeopleVariant } from './people-variants';

const SHOES_HEX = '#20242b';
const SHIRT_TINT_BOOST = 1.12;
const TEXTURE_CACHE = new WeakMap<Scene, Map<string, Texture>>();
/** Disconnected/ghost avatar alpha (remote-avatars.ts); pre-created shared material. */
const DIM_ALPHA = 0.35;
const HAIR_ALPHA_CUTOFF = 0.2; // lower than 0.35 so sparse hair cards read denser
const SCALP_HAIR_DARKEN = 0.8; // darkened hair tint: scalp reads as hair, not skin
const HAIR_STYLES = [
  'bob02',
  'braid01',
  'fedora',
  'long01',
  'ponytail01',
  'short01',
  'short04',
] as const;
const SKIN_GROUPS = ['young', 'middle', 'old'] as const;
const OUTFITS = [...new Set(PEOPLE_VARIANTS.map(v => v.outfit))];

type PeopleRole = 'skin' | 'shirt' | 'pants' | 'shoes' | 'eye' | 'brow' | 'hair';

interface MeshRoleMeta {
  peopleRole?: PeopleRole;
  peopleStyle?: string;
  peopleKey?: string;
}

interface SharedMaterialSet {
  materials: Map<string, PBRMaterial>;
  crowd: PBRMaterial;
}

const SHARED = new WeakMap<Scene, SharedMaterialSet>();

/** Textures need a DOM image loader; unit tests on NullEngine run colour-only. */
function texturesAvailable(): boolean {
  return typeof document !== 'undefined';
}

function textureFor(scene: Scene, name: string): Texture | null {
  if (!texturesAvailable()) return null;
  let sceneCache = TEXTURE_CACHE.get(scene);
  if (!sceneCache) {
    sceneCache = new Map();
    TEXTURE_CACHE.set(scene, sceneCache);
    scene.onDisposeObservable.addOnce(() => sceneCache!.clear());
  }
  let texture = sceneCache.get(name);
  if (!texture) {
    // glTF UVs are top-left origin: do not flip V on upload.
    texture = new Texture(
      peopleTextureUrl(name),
      scene,
      false,
      false,
      Texture.TRILINEAR_SAMPLINGMODE,
    );
    sceneCache.set(name, texture);
  }
  return texture;
}

function linearTint(color: Color3, boost = 1): Color3 {
  const lin = color.toLinearSpace();
  return new Color3(
    Math.min(1, lin.r * boost),
    Math.min(1, lin.g * boost),
    Math.min(1, lin.b * boost),
  );
}

function skinGroupFor(category: PeopleCategory): string {
  if (category === 'oldWoman' || category === 'oldMan') return 'old';
  if (category === 'man') return 'middle';
  return 'young';
}

interface TintSet {
  shirt: Color3;
  pants: Color3;
  skin: Color3;
  hair: Color3;
}

function tintFor(appearance: Appearance): TintSet {
  return {
    shirt: linearTint(appearance.shirt, SHIRT_TINT_BOOST),
    pants: linearTint(appearance.pants, SHIRT_TINT_BOOST),
    skin: linearTint(appearance.skin, 1.08),
    hair: linearTint(appearance.hair, 1.2),
  };
}

function materialName(key: string, alpha: number): string {
  let base: string;
  if (key.startsWith('cloth:')) base = `people-shirt:pants:${key.slice(6)}`;
  else base = `people-${key.replace(':', '-')}`;
  return alpha < 0.999 ? `${base}:dim` : base;
}

function buildMaterial(scene: Scene, key: string, alpha: number): PBRMaterial {
  const material = new PBRMaterial(materialName(key, alpha), scene);
  material.metallic = 0;
  material.albedoColor = Color3.White();
  material.albedoTexture = null;
  material.backFaceCulling = true;
  if (key.startsWith('cloth:')) {
    material.roughness = 0.9;
    material.albedoTexture = textureFor(scene, `cloth-${key.slice(6)}`);
  } else if (key.startsWith('skin:')) {
    material.roughness = 0.72;
    material.albedoTexture = textureFor(scene, `skin-${key.slice(5)}`);
  } else if (key.startsWith('hair:')) {
    const style = key.slice(5);
    material.roughness = 0.85;
    material.backFaceCulling = false;
    if (style === 'fedora') {
      material.albedoTexture = textureFor(scene, 'hair-fedora');
    } else {
      material.albedoTexture = textureFor(scene, `hair-${style}`);
      material.useAlphaFromAlbedoTexture = true;
      material.alphaCutOff = HAIR_ALPHA_CUTOFF;
    }
  } else if (key === 'shoes') {
    material.roughness = 0.7;
    material.albedoColor = Color3.FromHexString(SHOES_HEX).toLinearSpace();
  } else if (key === 'eye') {
    material.roughness = 0.25;
    material.albedoTexture = textureFor(scene, 'eye');
  } else if (key === 'brow') {
    material.roughness = 0.8;
  }
  if (alpha < 0.999) {
    material.alpha = alpha;
    material.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
  } else {
    material.alpha = 1;
    material.transparencyMode =
      key.startsWith('hair:') && key !== 'hair:fedora'
        ? PBRMaterial.PBRMATERIAL_ALPHATEST
        : PBRMaterial.PBRMATERIAL_OPAQUE;
  }
  return material;
}

function allSlotKeys(): string[] {
  return [
    ...OUTFITS.map(outfit => `cloth:${outfit}`),
    ...SKIN_GROUPS.map(group => `skin:${group}`),
    ...HAIR_STYLES.map(style => `hair:${style}`),
    'shoes',
    'eye',
    'brow',
  ];
}

function sharedFor(scene: Scene): SharedMaterialSet {
  const existing = SHARED.get(scene);
  if (existing) return existing;
  const materials = new Map<string, PBRMaterial>();
  for (const key of allSlotKeys()) {
    for (const alpha of [1, DIM_ALPHA]) {
      materials.set(`${key}@${alpha}`, buildMaterial(scene, key, alpha));
    }
  }
  const crowd = new PBRMaterial('people-crowd', scene);
  crowd.metallic = 0;
  crowd.roughness = 0.9;
  crowd.albedoColor = Color3.White();
  crowd.backFaceCulling = true;
  const set: SharedMaterialSet = { materials, crowd };
  SHARED.set(scene, set);
  scene.onDisposeObservable.addOnce(() => SHARED.delete(scene));
  return set;
}

function materialFor(
  scene: Scene,
  set: SharedMaterialSet,
  key: string,
  alpha: number,
): PBRMaterial {
  const rounded = alpha >= 0.999 ? 1 : Math.round(Math.max(0, alpha) * 1000) / 1000;
  const cacheKey = `${key}@${rounded}`;
  let material = set.materials.get(cacheKey);
  if (!material) {
    material = buildMaterial(scene, key, rounded);
    set.materials.set(cacheKey, material);
  }
  return material;
}

function baseMaterialName(name: string): string {
  return name.startsWith('Clone of ') ? name.slice('Clone of '.length) : name;
}

function parseRole(base: string): { role: PeopleRole; style?: string; outfit?: string } | null {
  if (base.startsWith('hair:')) return { role: 'hair', style: base.slice(5) };
  if (base.startsWith('shirt:')) return { role: 'shirt', outfit: base.slice(6) };
  if (base.startsWith('pants:')) return { role: 'pants', outfit: base.slice(6) };
  if (base === 'skin') return { role: 'skin' };
  if (base === 'shoes') return { role: 'shoes' };
  if (base === 'eye') return { role: 'eye' };
  if (base === 'brow') return { role: 'brow' };
  return null;
}

function keyForRole(
  role: PeopleRole,
  style: string | undefined,
  outfit: string | undefined,
  variant: PeopleVariant,
): string {
  if (role === 'skin') return `skin:${skinGroupFor(variant.category)}`;
  if (role === 'hair') return `hair:${style ?? 'short04'}`;
  if (role === 'shirt' || role === 'pants') return `cloth:${outfit ?? variant.outfit}`;
  return role;
}

/**
 * Rewrites a parsed body template's mesh materials to the scene's shared set
 * once, before instantiation, so instantiateModelsToScene adds no materials.
 */
export function prepareBodyTemplateMaterials(
  scene: Scene,
  container: AssetContainer,
  variant: PeopleVariant,
): void {
  const shared = sharedFor(scene);
  for (const mesh of container.meshes) {
    const material = mesh.material;
    if (!material) continue;
    const meta = mesh.metadata as MeshRoleMeta | null;
    if (meta?.peopleKey) continue;
    const parsed = parseRole(baseMaterialName(material.name ?? ''));
    if (!parsed) continue;
    const peopleKey = keyForRole(parsed.role, parsed.style, parsed.outfit, variant);
    mesh.metadata = {
      ...(meta ?? {}),
      peopleRole: parsed.role,
      ...(parsed.style ? { peopleStyle: parsed.style } : {}),
      peopleKey,
    };
    mesh.material = materialFor(scene, shared, peopleKey, 1);
  }
}

/** Single vertex-colour material shared by every crowd LOD mesh in the scene. */
export function sharedCrowdMaterial(scene: Scene): PBRMaterial {
  return sharedFor(scene).crowd;
}

function roleColor(role: PeopleRole, style: string | undefined, tint: TintSet): Color3 {
  if (role === 'skin') return tint.skin;
  if (role === 'shirt') return tint.shirt;
  if (role === 'pants') return tint.pants;
  if (role === 'hair') return style === 'fedora' ? tint.shirt : tint.hair;
  if (role === 'brow') return tint.hair;
  return Color3.White();
}

function fillColors(colors: Float32Array, color: Color3): void {
  for (let i = 0; i < colors.length; i += 4) {
    colors[i] = color.r;
    colors[i + 1] = color.g;
    colors[i + 2] = color.b;
    colors[i + 3] = 1;
  }
}

interface TintEntry {
  mesh: Mesh;
  role: PeopleRole;
  style?: string;
  key: string;
  colors: Float32Array | null;
  scalp?: Float32Array | null;
}

export interface AvatarMaterialSet {
  materials: PBRMaterial[];
  applyAppearance(appearance: Appearance): void;
  setAlpha(alpha: number): void;
  dispose(): void;
}

/**
 * Assigns shared scene materials and per-mesh vertex-colour tints to one
 * avatar's cloned meshes. Never creates materials after the shared set exists.
 */
export function setupAvatarMaterials(
  scene: Scene,
  variant: PeopleVariant,
  appearance: Appearance,
  meshes: readonly Mesh[],
  hairStyle: string | null = null,
): AvatarMaterialSet {
  const shared = sharedFor(scene);
  const entries: TintEntry[] = [];
  const tint = tintFor(appearance);
  const scalp = scalpWeightsForMeshes(variant.id, hairStyle, meshes);
  for (const mesh of meshes) {
    const meta = mesh.metadata as MeshRoleMeta | null;
    const role = meta?.peopleRole;
    const key = meta?.peopleKey;
    if (!role || !key) continue;
    const tinted =
      role === 'skin' || role === 'shirt' || role === 'pants' || role === 'hair' || role === 'brow';
    let colors: Float32Array | null = null;
    if (tinted) {
      mesh.makeGeometryUnique();
      const count = mesh.getTotalVertices();
      colors = new Float32Array(count * 4);
      if (role === 'skin' && scalp)
        fillScalpColors(colors, tint.skin, tint.hair, scalp, SCALP_HAIR_DARKEN);
      else fillColors(colors, roleColor(role, meta?.peopleStyle, tint));
      mesh.setVerticesData(VertexBuffer.ColorKind, colors, true);
      mesh.useVertexColors = true;
      mesh.hasVertexAlpha = false;
    }
    mesh.material = materialFor(scene, shared, key, 1);
    entries.push({ mesh, role, style: meta?.peopleStyle, key, colors, scalp });
  }
  const materials: PBRMaterial[] = [];
  const collect = (): void => {
    materials.length = 0;
    const seen = new Set<PBRMaterial>();
    for (const entry of entries) {
      const material = entry.mesh.material as PBRMaterial | null;
      if (material && !seen.has(material)) {
        seen.add(material);
        materials.push(material);
      }
    }
  };
  const applyAppearance = (next: Appearance): void => {
    const nextTint = tintFor(next);
    for (const entry of entries) {
      if (!entry.colors) continue;
      if (entry.role === 'skin' && entry.scalp) {
        fillScalpColors(entry.colors, nextTint.skin, nextTint.hair, entry.scalp, SCALP_HAIR_DARKEN);
      } else fillColors(entry.colors, roleColor(entry.role, entry.style, nextTint));
      entry.mesh.updateVerticesData(VertexBuffer.ColorKind, entry.colors, false);
    }
  };
  const setAlpha = (alpha: number): void => {
    const clamped = Math.min(1, Math.max(0, Number.isFinite(alpha) ? alpha : 1));
    for (const entry of entries) {
      entry.mesh.material = materialFor(scene, shared, entry.key, clamped);
    }
    collect();
  };
  applyAppearance(appearance);
  setAlpha(1);
  return {
    materials,
    applyAppearance,
    setAlpha,
    dispose(): void {
      entries.length = 0;
      materials.length = 0;
    },
  };
}
