// The numbers of the plants, shared by the map package, the tree library and the forest.

export const SPECIES = [
  'spruce',
  'oak',
  'birch',
  'linden',
  'poplar',
  'willow',
  'pine',
  'chestnut',
  'maple',
  'fruit',
  'alder',
  'locust',
  'blue_spruce',
  'thuja',
  'lilac',
  'shrub',
  'walnut',
  'willow_bush',
] as const;
export type Species = (typeof SPECIES)[number];

export const SPECIES_NUMBER = Object.fromEntries(SPECIES.map((name, i) => [name, i])) as Record<
  Species,
  number
>;

/** The six kinds of `trees.json`, in the order of that file, and their heights at scale 1, m. */
export const OLD_SPECIES = ['spruce', 'oak', 'poplar', 'birch', 'linden', 'willow'] as const;
export const OLD_HEIGHT_M = [13, 10.2, 14, 11, 11, 9.4] as const;

/** Trunk of a tree one metre tall, half, m: a tree of 12 m stands on 0.48 m of wood. */
export const TRUNK_PER_HEIGHT = 0.02;

/** Radius of a crown of middle width, as a share of the height of the plant. */
export const CROWN_PER_HEIGHT: readonly number[] = [
  0.2, 0.4, 0.25, 0.32, 0.12, 0.44, 0.24, 0.38, 0.35, 0.5, 0.26, 0.32, 0.22, 0.17, 0.5, 0.55, 0.45,
  0.55,
];
