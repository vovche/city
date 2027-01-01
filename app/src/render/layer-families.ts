// Visibility layers of the Okhtyrka city (CB-L1): which family a baked material or a live-system
// mesh belongs to. Pure functions, no Babylon imports: the prefixes are the same ones the ground,
// lighting and heightfield plugins already parse (ground-plugin.ts, lighting.ts, heightfield-plugin.ts).
// Every material of the package belongs to exactly one layer; what no rule knows falls back to
// `buildings` (the safest thing to hide while editing) and is reported by `unclassified()`.

export const LAYER_IDS = [
  'buildings',
  'roads',
  'water',
  'ground',
  'trees',
  'fences',
  'props',
  'cars',
  'people',
  'rail',
] as const;

export type LayerId = (typeof LAYER_IDS)[number];

/** Layers that own meshes: every visibility layer now owns its meshes. */
export type MeshLayerId = LayerId;

export const MESH_LAYER_IDS: readonly MeshLayerId[] = LAYER_IDS;

/** Player-facing names (Ukrainian), in the order of the settings list. */
export const LAYER_LABELS: Readonly<Record<LayerId, string>> = {
  buildings: 'Будинки',
  roads: 'Дороги',
  water: 'Вода',
  ground: 'Земля',
  trees: 'Дерева',
  fences: 'Паркани',
  props: 'Дрібниці',
  cars: 'Машини',
  people: 'Люди',
  rail: 'Залізниця',
};

export function isLayerId(value: string): value is LayerId {
  return (LAYER_IDS as readonly string[]).includes(value);
}

type NamedRule = readonly [MeshLayerId, RegExp];

/**
 * Material-name rules, first match wins. Order matters only where prefixes overlap
 * (`river_*` is water, `path_river_*` is a road; `train_roof` is rail but church assets that
 * reuse it are caught earlier by the `static/asset/` mesh rule).
 */
const MATERIAL_RULES: readonly NamedRule[] = [
  ['trees', /^(tree_|foliage_tree|region_tree)/],
  ['cars', /^(car_|cars\/|parked\/far-car)/],
  ['rail', /^(rail_|region_rail|train_|station_|dynamic\/train)/],
  ['water', /^(water$|region_water|river_|pier_)/],
  ['ground', /^(ground_|green_|terrain|horizon)/],
  [
    'roads',
    /^(road_|region_road|sidewalk$|sidewalk_pavers$|asphalt_plain|yard_asphalt|path($|_)|house_path|shoulder_|bridge_|bump_)/,
  ],
  ['fences', /^(fence_|gate_)/],
  [
    'props',
    /^(lamp_|pole_|sign_|shop_sign|street_face|traffic_|awning_|bench_|bin_|bus_|wire$|grave_|dynamic\/crossing)/,
  ],
  [
    'buildings',
    new RegExp(
      '^(' +
        [
          'ac_',
          'balcony_',
          'block_plinth',
          'brick',
          'building_',
          'chimney_',
          'church_',
          'colour-',
          'concrete',
          'curtain_',
          'door_',
          'facade_',
          'flashing',
          'foundation',
          'gas_',
          'glass',
          'grille',
          'high-',
          'house_(brick|facade|timber|trim)',
          'interior',
          'kit_atlas',
          'landmark_',
          'lyceum_',
          'metal_',
          'painted-',
          'panel',
          'patch',
          'plate_',
          'plinth',
          'pvc',
          'region_(wall|roof|photo|school)',
          'resource-',
          'roof',
          'school',
          'seam',
          'siding_',
          'step_',
          'tile-floor',
          'vent_',
          'window_',
          'wood_old',
          '(plain|plaster_smooth|plaster_worn|wood_planks)__',
        ].join('|') +
        ')',
    ),
  ],
];

/** Source material of a merged outdoor batch: `[tree_canopy/]outdoor-batch/[[ground:x]/]<name>/<key>`. */
const BATCH_MATERIAL = /^(?:tree_canopy\/)?outdoor-batch\/(?:\[ground:[a-z-]+\]\/)?([^/]+)\//;

/** Whether a material name is known by an explicit rule (a fallback is not "known"). */
export function classifyMaterial(materialName: string): MeshLayerId | null {
  const batch = BATCH_MATERIAL.exec(materialName);
  if (batch && materialName.startsWith('tree_canopy/')) return 'trees';
  const name = batch ? batch[1]! : materialName;
  for (const [layer, pattern] of MATERIAL_RULES) if (pattern.test(name)) return layer;
  return null;
}

/** What the controller knows about one mesh when it classifies it. */
export interface LayerProbe {
  name: string;
  /** names of the materials (several for a multi-material mesh), empty without one */
  materials: readonly string[];
  /** parent chain names, nearest first */
  ancestors: readonly string[];
  /** `metadata.cityLayer` stamped by the outdoor batcher on a merged batch */
  stampedLayer?: string | undefined;
  volumetricTree?: boolean;
  treeCanopy?: boolean;
}

export interface LayerVerdict {
  layer: MeshLayerId;
  /** false: no explicit rule matched and the mesh fell back to `buildings` */
  known: boolean;
}

/** City meshes the unknown-material fallback applies to (everything else is left alone). */
const CITY_MESH = /^(static\/|outdoor\/batch\/|hero_lod_)/;

/** Mesh-name rules of live systems (traffic, parked cars, pedestrians, crossings, trees, heroes). */
const NAME_RULES: readonly NamedRule[] = [
  // Fixed editor overlays follow the same mask as their baked counterparts. Selection,
  // danger and ghost paint are shared across tools and filtered by the editor instead.
  ['buildings', /^edit\/(buildings|added|added-lines|proxy-\w+|removed|hover)$/],
  ['roads', /^edit\/roads$/],
  ['fences', /^edit\/fence$/],
  ['trees', /^edit\/tree$/],
  ['trees', /^volumetric-trees\//],
  ['cars', /^(parked\/|traffic\/|static\/okhtyrka\/parked-parts)/],
  ['people', /^ped-/],
  ['rail', /^dynamic\/train/],
  ['props', /^dynamic\/crossing/],
  ['buildings', /^(static\/asset\/|hero_lod_|hero\/)/],
];

function isMeshLayerId(value: string | undefined): value is MeshLayerId {
  return value !== undefined && isLayerId(value);
}

/**
 * Layer of a mesh, or null when it is not part of the city (avatars, sky, effects, editor
 * overlays). Precedence: stamped layer, live-system names, ancestors (hero models), then the
 * material of the mesh, then the material segment of the mesh name.
 */
export function classifyMesh(probe: LayerProbe): LayerVerdict | null {
  if (isMeshLayerId(probe.stampedLayer)) return { layer: probe.stampedLayer, known: true };
  if (probe.volumetricTree) return { layer: 'trees', known: true };
  if (probe.treeCanopy) return { layer: 'trees', known: true };
  for (const [layer, pattern] of NAME_RULES) {
    if (pattern.test(probe.name)) return { layer, known: true };
  }
  if (probe.ancestors.some(ancestor => ancestor.startsWith('hero/'))) {
    return { layer: 'buildings', known: true };
  }
  for (const material of probe.materials) {
    const layer = classifyMaterial(material);
    if (layer) return { layer, known: true };
  }
  const segment = /^static\/[^/]+\/([^/]+)/.exec(probe.name)?.[1];
  const byName = segment ? classifyMaterial(segment) : null;
  if (byName) return { layer: byName, known: true };
  if (probe.name === 'horizon') return { layer: 'ground', known: true };
  if (!CITY_MESH.test(probe.name)) return null;
  return { layer: 'buildings', known: false };
}

/** Layer of one baked material name for the batcher's merge key (unknown → buildings). */
export function layerOfMaterialName(materialName: string): MeshLayerId {
  return classifyMaterial(materialName) ?? 'buildings';
}
