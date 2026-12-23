/** Exact exporter roles only. Authored atlas cells, signs, room/NHA facades and
 * road markings must survive the conversion with their original UV layout. */
export interface Surface {
  key: string;
  projection: 'ground' | 'plane' | 'slate' | 'sleeper';
  /** Share of the new texture's own colour. Below 0.5 the underlying tone also
   * takes the new relative grain; zero therefore keeps the local paint or source
   * imagery exactly, on average and at any distance. */
  albedo: number;
  /** Break the repeat with a second, axis-swapped sample. Not for directional patterns. */
  detile?: boolean;
  /** Replace the old tiled diffuse with its mean: the new grain supersedes it. */
  flatBase?: boolean;
}

type Policy = Pick<Surface, 'detile' | 'flatBase'>;

const roles = new Map<string, Surface>();
function add(
  key: string,
  names: string,
  projection: Surface['projection'] = 'plane',
  albedo = 0.64,
  policy: Policy = {},
) {
  const role = { key, projection, albedo, ...policy };
  for (const name of names.split(' ')) roles.set(name, role);
}
/** Ground keeps its local tone, so road classes, paths and greens stay distinct
 * and neighbouring polygons do not jump in brightness. */
function ground(key: string, names: string, policy?: Policy) {
  add(key, names, 'ground', 0, policy);
}
/** Crops carry their identity in the photographed colour; the zone tone has none. */
function crop(key: string, names: string, policy?: Policy) {
  add(key, names, 'ground', 0.76, policy);
}
const DETILE: Policy = { detile: true };
const ASPHALT: Policy = { detile: true, flatBase: true };

// Keep the kerb and wheel-track masks in the original road coordinate system.
// World XZ makes the aggregate continuous across junctions and tile seams.
ground('mat-coarse-wearing-course', 'road_major region_road_major', ASPHALT);
ground('mat-oxidised-chip-seal', 'road_minor region_road_minor', ASPHALT);
ground('mat-ravelling-pavement', 'road_service yard_asphalt', ASPHALT);
ground('mat-fatigue-cracking', 'asphalt_plain', ASPHALT);
ground('mat-broomed-road-cement', 'road_concrete');
ground('17-packed-earth', 'road_dirt', DETILE);
ground('mat-dry-clay-road', 'region_road_service', DETILE);
ground('mat-broken-brick-fill', 'shoulder_dirt');
ground('mat-limestone-base', 'road_gravel');
ground('mat-washed-footway', 'sidewalk');
ground('mat-frost-scaled-walk', 'house_path');
ground('mat-red-granite-screenings', 'path');
ground('mat-river-shingle', 'path_river_gravel');
ground('mat-root-bound-trail', 'path_river_dirt');
ground('mat-granite-ballast', 'rail_ballast region_rail');
add('mat-creosote-sleeper', 'rail_sleeper', 'sleeper');
add('mat-industrial-mill-scale', 'rail_metal');
add('mat-broomed-road-cement', 'bridge_concrete bridge_pier');

// No cereal-stubble texture was approved. Keep the fourth field fallow.
crop('mat-tilled-chernozem', 'ground_field_0');
crop('mat-winter-wheat', 'ground_field_1');
crop('mat-sunflower-seedlings', 'ground_field_2');
crop('mat-dry-bunchgrass', 'ground_field_3', DETILE);
ground('mat-dry-bunchgrass', 'ground_grass_1 green_meadow_a', DETILE);
ground('mat-lush-broad-grass', 'ground_grass_2 green_meadow_b', DETILE);
ground('mat-park-fescue', 'ground_grass_0 green_park', DETILE);
ground('18-verge', 'green_grass', DETILE);
ground('mat-woodland-duff', 'green_forest', DETILE);
ground('mat-moss-cushions', 'green_cemetery', DETILE);
ground('mat-sedge-mat', 'green_meadow_c', DETILE);
ground('mat-wet-silt', 'ground_wet_bank');
ground('mat-alluvial-sand', 'ground_sand');
ground('mat-tilled-chernozem', 'terrain');

// The original corrugated sheets carry baked waves, laps and paint. Add
// mineral or zinc grain without bleaching coloured steel or losing the profile.
add('19-roof-fibre-cement', 'roof_slate_tex', 'slate', 0.32);
add('19-roof-fibre-cement', 'roof_slate roof_slate_dark roof_gray region_roof_b');
add('mat-roof-mineral-felt', 'roof_flat roof');
add('mat-bitumen-coating', 'roof_cap station_roof');
add(
  'mat-zinc-spangle',
  'roof_metal_red roof_metal_green roof_metal_blue roof_metal_brown roof_brown roof_red roof_green region_roof_a region_roof_c region_roof_d',
  'plane',
  0,
);
add('mat-zinc-spangle', 'flashing roof_metal roof_ridge metal_trim fence_metal');

add('20-limewash', 'house_brick_white church_wall');
add('mat-cream-roughcast', 'region_wall_a landmark_plaster building_default');
add('mat-ochre-scraped-render', 'region_wall_b');
add('mat-ochre-scraped-render', 'house_brick_red', 'plane', 0);
add('mat-factory-cement-slurry', 'region_wall_c building_industrial');
add('mat-factory-cinder-mix', 'foundation building_garage');
add('mat-shop-mosaic-render', 'block_plinth building_commercial');
add('mat-panel-cast-skin', 'concrete balcony_slab plinth');
add('mat-panel-repair-mortar', 'patch panel_patch');
add('mat-panel-stone-dash', 'balcony_panel');
add('mat-aged-joint-mastic', 'seam');
add('mat-balcony-vinyl', 'siding_white siding_beige', 'plane', 0.3);
add('mat-frost-scaled-walk', 'station_concrete step_concrete');
add('mat-silvered-pine', 'house_timber wood_old pole_wood');
add('mat-sawn-honey-pine', 'fence_wood gate_wood');
add('mat-penetrating-wood-stain', 'door_wood balcony_wood balcony_board fence_wood_dark');
add('mat-cottage-oil-paint', 'house_trim_red house_trim_blue house_trim_roof', 'plane', 0);
add('mat-fence-cast-stone', 'fence_concrete fence_plinth');
add('mat-wire-zinc-bloom', 'fence_mesh wire', 'plane', 0);
add('mat-gate-repaint', 'gate_metal fence_green fence_blue', 'plane', 0.25);
add('mat-utility-pole-cement', 'pole_concrete');
add('mat-gas-pipe-enamel', 'gas_yellow gas_pipe');
add('mat-hammered-door-finish', 'door_metal');
add('mat-steel-deep-oxidation', 'metal_rust');
add('mat-awning-canvas', 'awning_green awning_cream awning_blue awning_red', 'plane', 0);

export function citySurface(name: string): Surface | undefined {
  return roles.get(name);
}
