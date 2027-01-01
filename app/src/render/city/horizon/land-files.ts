// The pictures of the far land and how they lie on the world. Made by tools/horizon.
import { TOWN } from '../../../app/town';

export const LAND_ROOT = TOWN.land;
/** The map they were painted from. */
export const LAND_WORLD = 'osm-okhtyrka-be1363c9db';

/** Half a side of the two pictures around the middle of the town, m: the region and the town. */
export const REGION_HALF_M = TOWN.regionHalfM;
export const TOWN_HALF_M = TOWN.pictureHalfM;
/** The finer picture ends a little before its edge, where its blur would read beyond it, m. */
export const TOWN_USED_M = TOWN.pictureUsedM;
/** Half a side of the square with streets and houses in detail, m. */
export const CITY_HALF_M = TOWN.halfM;

/** Layers of the texture. */
export const LAND_LAYER = { region: 0, town: 1 } as const;

/**
 * What alpha says about a place, 0..1. Neighbouring kinds meet through open land, so a blurred
 * edge never turns into a third kind for more than a pixel.
 */
export const LAND_KIND = { water: 0, open: 0.5, built: 0.62, woods: 1 } as const;

/** Alpha of one pixel of `land-kinds.webp` (red woods, green water, blue built-up), 0..255. */
export function landAlpha(woods: number, water: number, built: number): number {
  const w = woods / 255;
  const { open, built: houses } = LAND_KIND;
  const dry = open + (1 - open) * w + (houses - open) * (built / 255) * (1 - w);
  return Math.round(dry * (1 - water / 255) * 255);
}
