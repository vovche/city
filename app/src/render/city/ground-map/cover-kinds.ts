// The words of the ground map: what a place can be, and the numbers the worker, the shader and
// everybody who asks on the CPU agree on.

/** What covers the ground. Channel of the picture in the same order: red, green, blue. */
export const CHANNEL = { earth: 0, bed: 1, hard: 2 } as const;
export type Channel = (typeof CHANNEL)[keyof typeof CHANNEL];

/** Kinds of beaten earth. */
export const EARTH = { soil: 0, sand: 1, gravelly: 2 } as const;
/** Kinds of hard ground. */
export const HARD = { concrete: 0, gravel: 1, slabs: 2, asphalt: 3 } as const;
/** What grows in a bed. */
export const CROP = {
  potato: 0,
  cabbage: 1,
  onion: 2,
  maize: 3,
  bare: 4,
  berry: 5,
  sunflower: 6,
  flowers: 7,
} as const;
export type Crop = (typeof CROP)[keyof typeof CROP];

/** Metres between two rows, by crop. */
export const ROW_M: readonly number[] = [0.7, 0.6, 0.35, 0.7, 0.7, 1.5, 0.75, 0.45];
/** Share of a bed that leaves hide when seen from above, by crop. */
export const LEAF_SHARE: readonly number[] = [0.62, 0.55, 0.35, 0.5, 0.04, 0.6, 0.5, 0.6];

/** What the fourth channel says about a patch: how much leaves hide, or how much of it is sand. */
export const fourthOf = (channel: Channel, kind: number): number =>
  channel === CHANNEL.bed
    ? LEAF_SHARE[kind]!
    : Number(channel === CHANNEL.earth && kind === EARTH.sand);

/** Directions of the rows are kept in this many steps over half a turn. */
export const TURN_STEPS = 256;
/** Steps of the place of the first row, over one distance between rows. */
export const PHASE_STEPS = 256;

/**
 * One texel of the detail layer: r = crop | earth << 4 | hard << 6, g = direction across the rows,
 * b = a number of the bed or yard, a = where its first row lies.
 */
export const packKinds = (crop: number, earth: number, hard: number): number =>
  crop | (earth << 4) | (hard << 6);
export const unpackKinds = (r: number): { crop: number; earth: number; hard: number } => ({
  crop: r & 15,
  earth: (r >> 4) & 3,
  hard: r >> 6,
});
