// Semantic palette classes of the city materials for the editor views (city-view.ts). Pure apart
// from the cached `cityViewLookFor`: a merged outdoor batch is classified by its *source* material
// (`[tree_canopy/]outdoor-batch/[[ground:x]/]<source>/<key>`), and names are matched by whole
// tokens, never by substrings ("outdoor" must not read as "door").
import type { Material } from '@babylonjs/core/Materials/material';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { groundFamily, materialGroundFamily, type GroundFamily } from './ground-plugin';
import { classifyMaterial } from './layer-families';

/** Palette category codes shared with the GLSL (city-view-shader.ts). */
export const VIEW_CATEGORY = {
  none: 0,
  ground: 1,
  road: 2,
  paving: 3,
  dirt: 4,
  marking: 5,
  water: 6,
  roof: 7,
  tree: 8,
  wall: 9,
  glass: 10,
  detail: 11,
  sky: 12,
  sand: 13,
  bark: 14,
  /** Building surface of unknown part: roof or wall is picked per fragment from the normal. */
  building: 15,
} as const;

/** Roof colour families; `auto` takes the hue of the source colour. */
export const ROOF_FAMILY = {
  auto: 0,
  red: 1,
  slate: 2,
  slateDark: 3,
  brown: 4,
  green: 5,
  metal: 6,
  flat: 7,
  metalRed: 8,
  metalGreen: 9,
  metalBlue: 10,
  metalBrown: 11,
  gold: 12,
} as const;

export const GROUND_FAMILY = {
  lawn: 0,
  meadow: 1,
  park: 2,
  forest: 3,
  cemetery: 4,
  field: 5,
} as const;
export const ROAD_FAMILY = { asphalt: 0, yard: 1, concrete: 2 } as const;
export const PAVING_FAMILY = { sidewalk: 0, path: 1, embankment: 2 } as const;
export const DIRT_FAMILY = { soil: 0, gravel: 1, shoulder: 2 } as const;
export const SAND_FAMILY = { sand: 0, bank: 1 } as const;
export const TREE_FAMILY = { broadleaf: 0, birch: 1, poplar: 2, conifer: 3 } as const;
export const BARK_FAMILY = { dark: 0, birch: 1 } as const;

export interface CityViewLook {
  category: number;
  /** colour family inside the category (ROOF_FAMILY, GROUND_FAMILY, ...); 0 = default/auto */
  family: number;
  /** stable 0..1 seed from the source name, for slight tone variation */
  seed: number;
}

export interface CityMaterialName {
  /** source material name, lower case, without batch prefix/key or lightmap suffix */
  base: string;
  /** merged crown batch (`tree_canopy/outdoor-batch/...`) */
  canopy: boolean;
  /** ground family stamped on a batch name (`[ground:x]`), null when absent */
  ground: GroundFamily | null;
}

const BATCH_NAME = /^(tree_canopy\/)?outdoor-batch\/(?:\[ground:([a-z-]+)\]\/)?([^/]+)\//;
const LIGHTMAP_SUFFIX = /@bell-lm:.*$/;

export function parseCityMaterialName(name: string): CityMaterialName {
  const lower = (name ?? '').toLowerCase();
  const batch = BATCH_NAME.exec(lower);
  const base = (batch ? batch[3]! : lower).replace(LIGHTMAP_SUFFIX, '');
  return {
    base,
    canopy: batch?.[1] !== undefined,
    ground: batch?.[2] ? (batch[2] as GroundFamily) : null,
  };
}

function seedOf(base: string): number {
  let h = 2166136261;
  for (let i = 0; i < base.length; i++) {
    h ^= base.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

type Tokens = ReadonlySet<string>;
const any = (t: Tokens, list: readonly string[]): boolean => list.some(word => t.has(word));
const words = (text: string): readonly string[] => text.trim().split(/\s+/);

function roofFamily(t: Tokens): number {
  const metal = t.has('metal') || t.has('galv');
  if (metal && t.has('red')) return ROOF_FAMILY.metalRed;
  if (metal && t.has('green')) return ROOF_FAMILY.metalGreen;
  if (metal && t.has('blue')) return ROOF_FAMILY.metalBlue;
  if (metal && t.has('brown')) return ROOF_FAMILY.metalBrown;
  if (metal) return ROOF_FAMILY.metal;
  if (t.has('gold')) return ROOF_FAMILY.gold;
  if (t.has('red')) return ROOF_FAMILY.red;
  if (t.has('slate') && t.has('dark')) return ROOF_FAMILY.slateDark;
  if (t.has('slate')) return ROOF_FAMILY.slate;
  if (any(t, ['brown', 'wood'])) return ROOF_FAMILY.brown;
  if (t.has('green')) return ROOF_FAMILY.green;
  if (any(t, ['flat', 'bitumen', 'gray', 'grey'])) return ROOF_FAMILY.flat;
  return ROOF_FAMILY.auto;
}

/** Fittings and furniture of a building: they keep their own colours in the urban view. */
const BUILDING_DETAIL = words(`
  ac alu antenna bell blind cam canopy ceiling curtain desk door flashing floor frame galv gas
  grille interior laminate lambrequin letters lobby locker louvre meander metal photo pipe plant
  plate pot pvc rail seam sign sill step tulle vent`);
/** Unmistakable wall names; anything else of the building layer picks roof/wall per fragment. */
const WALL_WORDS = words(`
  atlas balcony band brick concrete facade foundation mortar panel plaster plinth siding timber
  trim wall wood`);

function buildingLook(t: Tokens, base: string): [number, number] {
  if (any(t, ['glass', 'glassblock']) || base === 'window_glass') return [VIEW_CATEGORY.glass, 0];
  if (any(t, ['roof', 'bitumen', 'dome']) || base === 'church_gold')
    return [VIEW_CATEGORY.roof, roofFamily(t)];
  if (any(t, BUILDING_DETAIL)) return [VIEW_CATEGORY.detail, 0];
  if (any(t, WALL_WORDS) || base.startsWith('panel')) return [VIEW_CATEGORY.wall, 0];
  return [VIEW_CATEGORY.building, 0];
}

function groundLook(t: Tokens): [number, number] {
  if (any(t, ['sand', 'beach'])) return [VIEW_CATEGORY.sand, SAND_FAMILY.sand];
  if (any(t, ['bank', 'shore', 'quay', 'wet'])) return [VIEW_CATEGORY.sand, SAND_FAMILY.bank];
  if (any(t, ['dirt', 'soil', 'garden', 'plot', 'yard'])) return [VIEW_CATEGORY.dirt, 0];
  if (t.has('field')) return [VIEW_CATEGORY.ground, GROUND_FAMILY.field];
  if (t.has('forest')) return [VIEW_CATEGORY.ground, GROUND_FAMILY.forest];
  if (t.has('park')) return [VIEW_CATEGORY.ground, GROUND_FAMILY.park];
  if (t.has('cemetery')) return [VIEW_CATEGORY.ground, GROUND_FAMILY.cemetery];
  if (t.has('meadow')) return [VIEW_CATEGORY.ground, GROUND_FAMILY.meadow];
  return [VIEW_CATEGORY.ground, GROUND_FAMILY.lawn];
}

function roadLook(t: Tokens, base: string): [number, number] {
  if (t.has('marking')) return [VIEW_CATEGORY.marking, 0];
  if (any(t, ['gravel', 'ballast'])) return [VIEW_CATEGORY.dirt, DIRT_FAMILY.gravel];
  if (t.has('shoulder')) return [VIEW_CATEGORY.dirt, DIRT_FAMILY.shoulder];
  if (t.has('dirt') || base === 'path') return [VIEW_CATEGORY.dirt, DIRT_FAMILY.soil];
  if (t.has('sidewalk')) return [VIEW_CATEGORY.paving, PAVING_FAMILY.sidewalk];
  if (t.has('path')) return [VIEW_CATEGORY.paving, PAVING_FAMILY.path];
  if (any(t, ['bridge', 'bump'])) return [VIEW_CATEGORY.detail, 0];
  if (t.has('concrete')) return [VIEW_CATEGORY.road, ROAD_FAMILY.concrete];
  if (any(t, ['yard', 'plain'])) return [VIEW_CATEGORY.road, ROAD_FAMILY.yard];
  return [VIEW_CATEGORY.road, ROAD_FAMILY.asphalt];
}

function treeLook(t: Tokens): [number, number] {
  if (any(t, ['bark', 'trunk', 'branch']))
    return [VIEW_CATEGORY.bark, t.has('birch') ? BARK_FAMILY.birch : BARK_FAMILY.dark];
  if (t.has('birch')) return [VIEW_CATEGORY.tree, TREE_FAMILY.birch];
  if (any(t, ['poplar', 'willow'])) return [VIEW_CATEGORY.tree, TREE_FAMILY.poplar];
  if (any(t, ['spruce', 'pine', 'fir'])) return [VIEW_CATEGORY.tree, TREE_FAMILY.conifer];
  return [VIEW_CATEGORY.tree, TREE_FAMILY.broadleaf];
}

function familyLook(family: GroundFamily, t: Tokens, base: string): [number, number] | null {
  switch (family) {
    case 'asphalt-road':
    case 'asphalt-plain':
    case 'paving':
    case 'dirt':
    case 'marking':
      return roadLook(t, base);
    case 'zone':
      return groundLook(t);
    default:
      return null;
  }
}

function lookOf(parsed: CityMaterialName, family: GroundFamily): [number, number] {
  const { base } = parsed;
  if (parsed.canopy) return [VIEW_CATEGORY.tree, TREE_FAMILY.broadleaf];
  if (/^edit\//.test(base)) return [VIEW_CATEGORY.none, 0];
  if (base === 'city-sky-mat') return [VIEW_CATEGORY.sky, 0];
  if (base === 'water' || base === 'region_water') return [VIEW_CATEGORY.water, 0];
  const t: Tokens = new Set(base.split(/[^a-z0-9]+/).filter(Boolean));
  const byFamily = familyLook(parsed.ground ?? family, t, base);
  if (byFamily) return byFamily;
  switch (classifyMaterial(base)) {
    case 'trees':
      return treeLook(t);
    case 'ground':
      return groundLook(t);
    case 'roads':
      return roadLook(t, base);
    case 'water':
      // River furniture (posts, timber) and the embankment atlas; the water itself is above.
      return t.has('atlas')
        ? [VIEW_CATEGORY.paving, PAVING_FAMILY.embankment]
        : [VIEW_CATEGORY.detail, 0];
    case 'rail':
      if (t.has('ballast')) return [VIEW_CATEGORY.dirt, DIRT_FAMILY.gravel];
      if (t.has('station') && t.has('roof')) return [VIEW_CATEGORY.roof, roofFamily(t)];
      return [VIEW_CATEGORY.detail, 0];
    case 'buildings':
      return buildingLook(t, base);
    default:
      return [VIEW_CATEGORY.detail, 0];
  }
}

const lookCache = new Map<string, CityViewLook>();

/**
 * Semantic palette class of a material name: batch prefix and lightmap suffix stripped, the
 * ground family (batch tag, then the given family) first, then the layer rules and name tokens.
 */
export function cityViewLook(name: string, family: GroundFamily = 'none'): CityViewLook {
  const key = `${family}|${name}`;
  const cached = lookCache.get(key);
  if (cached) return cached;
  const parsed = parseCityMaterialName(name);
  const [category, colourFamily] = lookOf(parsed, family);
  const look: CityViewLook = { category, family: colourFamily, seed: seedOf(parsed.base) };
  lookCache.set(key, look);
  return look;
}

interface CachedLook {
  name: string;
  texture: BaseTexture | null;
  look: CityViewLook;
}
const materialLooks = new WeakMap<Material, CachedLook>();

function diffuseOf(material: Material): BaseTexture | null {
  const bag = material as {
    diffuseTexture?: BaseTexture | null;
    albedoTexture?: BaseTexture | null;
  };
  return bag.diffuseTexture ?? bag.albedoTexture ?? null;
}

/**
 * Look of a live material, cached per material until its name or diffuse texture changes (the
 * plugin asks on every bind; batch materials are only recognised through the texture label).
 */
export function cityViewLookFor(material: Material): CityViewLook {
  const name = material.name ?? '';
  const texture = diffuseOf(material);
  const cached = materialLooks.get(material);
  if (cached && cached.name === name && cached.texture === texture) return cached.look;
  const look = /^edit\//.test(name)
    ? { category: VIEW_CATEGORY.none, family: 0, seed: 0 }
    : cityViewLook(name, materialGroundFamily(material));
  materialLooks.set(material, { name, texture, look });
  return look;
}

/** Ground family of a bare name (no texture); exported for tests and tools. */
export function nameGroundFamily(name: string): GroundFamily {
  return groundFamily(name, '');
}
