// Texture units of everything that draws the town. Between two frames they belong to Babylon.

/** Maps every lit program may read; the pass binds them before the first draw. */
export const UNIT = {
  uLightMap: 0,
  uSunMap: 1,
  uColours: 2,
  uReliefs: 3,
  uPictures: 4,
  uLooks: 5,
  uLampMap: 6,
  uGroundMap: 7,
  uSkyMap: 8,
  /** Distance to the edge of the water, tops of trees and houses (water/shore-glsl.ts). */
  uShoreMap: 9,
  /** Slopes of ripples, one tile that repeats (water/ripples.ts). */
  uRipples: 10,
  /** Clouds and clumps, one tile that repeats (ground/noise-map.ts); phones do without. */
  uNoiseMap: 11,
  /**
   * Colours and kinds of the land around the town (horizon/land-files.ts). A program may have 16
   * samplers, but every WebGL2 device has 32 units: this one leaves the lower ones to the layers.
   */
  uLandMap: 16,
  /** The stars over the town tonight (sky/star-map.ts). */
  uStarMap: 17,
} as const;

export type SharedMap = keyof typeof UNIT;
/** The maps that features of their own fill: black until one of them calls `setMap`. */
export type OpenMap =
  | 'uLampMap'
  | 'uGroundMap'
  | 'uSkyMap'
  | 'uShoreMap'
  | 'uRipples'
  | 'uNoiseMap'
  | 'uLandMap'
  | 'uStarMap';

/** The maps that are texture arrays. */
export const ARRAY_MAPS: ReadonlySet<SharedMap> = new Set<SharedMap>([
  'uColours',
  'uReliefs',
  'uPictures',
  'uGroundMap',
  'uLandMap',
]);

/** Units from here on belong to the layer that draws. */
export const FIRST_LAYER_UNIT = 12;
