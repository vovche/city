// What a material name of the map means to the page: its draw class, its place in the pile of
// flat ground layers, and the switch of the layers menu that hides it. Pure tables.
import { isGroundSurface, isWaterSurface } from '../../drive/surface-arrays';
import { BUCKET, GROUND_LAYERS, type Bucket } from './page-format';

/** Alpha-tested pictures: fences, sign faces. */
const MASKED = /^(fence_tex|sign_face|goal_net)$/;
/** Baked parked cars; some buildings wear their paint, too (page-cars.ts). */
const BAKED_CAR = /^car_/;
/** Baked reeds never show: the game draws better ones (water/shore-plants.ts). */
const BAKED_REED = /^river_atlas$/;
/**
 * Small things that stand about. They sit in ranges of their own, which end earlier than walls
 * and roofs do.
 */
const DETAIL =
  /^(wire|pole_|lamp_|traffic_|sign_|bus_|street_face|bench_|bin_|gate_|fence_|grave_|rail_|plate_|ac_|metal_antenna|balcony_rail|chimney_|door_|window_frame|awning|gas_|grille|river_wood|pier_post)/;

const LEVELS: readonly (readonly [RegExp, (typeof GROUND_LAYERS)[number]])[] = [
  // The black bands of a speed bump lie 5 mm over its yellow top, less than one step of a height.
  [/^(road_marking|bump_black)/, 'marking'],
  [/^((region_)?road_major|bump_yellow)$/, 'major'],
  [/^((region_)?road_minor|road_sett)$/, 'minor'],
  [/^((region_)?road_service|road_concrete)$/, 'service'],
  [/^(path|road_dirt|road_gravel|rail_ballast$|region_rail$)/, 'path'],
  [/^sidewalk(_pavers)?$/, 'sidewalk'],
  [/^(yard_|asphalt_plain|house_path|shoulder_)/, 'yard'],
];
const TERRAIN = /^(ground_|green_|terrain)/;
/** Floors of models carry people, but they are masonry: no soil, no weeds, no yard on them. */
const MODEL_FLOOR = /^floor_/;

export const isBakedCar = (material: string): boolean => BAKED_CAR.test(material);
export const isBakedReed = (material: string): boolean => BAKED_REED.test(material);

/** Level of a flat ground material, 0 for the terrain itself; -1 for everything that stands. */
export function groundLevel(material: string): number {
  for (const [names, layer] of LEVELS)
    if (names.test(material)) return GROUND_LAYERS.indexOf(layer);
  if (MODEL_FLOOR.test(material)) return -1;
  return TERRAIN.test(material) || isGroundSurface(material) ? 0 : -1;
}

export function bucketOf(material: string): Bucket {
  if (MASKED.test(material)) return BUCKET.masked;
  if (material === 'region_water' || isWaterSurface(material)) return BUCKET.water;
  if (groundLevel(material) >= 0) return BUCKET.ground;
  return DETAIL.test(material) ? BUCKET.detail : BUCKET.solid;
}
