// The pictures of the far land and how they lie on the world. Made by tools/horizon.
export const LAND_ROOT = '/assets/horizon';
/** The map they were painted from. It is part of their address: browsers keep them for a year. */
export const LAND_WORLD = 'osm-okhtyrka-57660c979c';

/** Half a side of the two pictures around the middle of the town, m: the region and the town. */
export const REGION_HALF_M = 15640;
export const TOWN_HALF_M = 5120;
/** The finer picture ends a little before its edge, where its blur would read beyond it, m. */
export const TOWN_USED_M = 5060;
/** Half a side of the square with streets and houses in detail, m. */
export const CITY_HALF_M = 4600;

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
