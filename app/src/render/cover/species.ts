// What grows where: the plants made of a few crossed pictures, and how they mix on every kind of
// ground. Plain tables; `speciesFloats` and `mixWords` bring them to the shader.
import { GROUND_KIND } from '../city/ground-kinds';
import type { PlantManifest } from './plant-pictures';

/** Where a plant stands, in the order of the shader (`habitatOf` in tuft-shader.ts). */
export const HABITAT = {
  none: 0,
  lawn: 1,
  meadow: 2,
  forest: 3,
  field: 4,
  bank: 5,
  /** The last step of a lawn or meadow before a road or path. */
  verge: 6,
  /** The foot of a house or block, and of a fence. */
  house: 7,
  fence: 8,
  /** Joints of paving and trodden earth. */
  crack: 9,
} as const;
export type Habitat = keyof typeof HABITAT;
export const HABITATS = Object.keys(HABITAT).length;

export const HABITAT_OF_KIND: Readonly<Record<number, number>> = {
  [GROUND_KIND.terrain]: HABITAT.field,
  [GROUND_KIND.lawn]: HABITAT.lawn,
  [GROUND_KIND.meadow]: HABITAT.meadow,
  [GROUND_KIND.forest]: HABITAT.forest,
  [GROUND_KIND.field]: HABITAT.field,
  [GROUND_KIND.bank]: HABITAT.bank,
  [GROUND_KIND.path]: HABITAT.crack,
  [GROUND_KIND.track]: HABITAT.crack,
  [GROUND_KIND.paving]: HABITAT.crack,
};

interface SpeciesRow {
  picture: string;
  /** Smallest and largest size, as a factor on the size in nature. */
  scale: readonly [number, number];
  /** Crossed cards: 3, 2 or 0 = lies flat on the ground. */
  cards: 0 | 2 | 3;
  /** How far the cards lean outwards, as a share of their height. */
  lean: number;
  /** Share of the colour that comes from the ground below: 1 for the grass of a lawn. */
  ground: number;
  /** Factor on its own colours: the pictures are brighter than plants are. */
  own: number;
  /** Shift of its own colours. */
  hue: readonly [number, number, number];
  /** Movement of the tip in a strong gust, m. */
  sway: number;
  /** Share of the picture one card shows, a piece of a row of blades; 1 = all of it. */
  part: number;
  /** Brightness of its foot; what is seen of a plant stays 1 on average. */
  foot: number;
  /** It stands in patches of this size, m; 0 = everywhere. */
  patchM: number;
}

const row = (
  picture: string,
  scale: SpeciesRow['scale'],
  more: Partial<Omit<SpeciesRow, 'picture' | 'scale'>> = {},
): SpeciesRow => ({
  picture,
  scale,
  cards: 3,
  lean: 0.25,
  ground: 0,
  own: 0.75,
  hue: [1, 1, 1],
  sway: 0.05,
  part: 1,
  foot: 0.7,
  patchM: 0,
  ...more,
});

export const SPECIES = {
  lawn: row('lawn', [0.8, 1.5], { ground: 1, lean: 0.75, sway: 0.012, part: 0.3, foot: 0.95 }),
  lawnTuft: row('tuft', [0.26, 0.5], { ground: 1, lean: 0.5, sway: 0.03, foot: 0.9 }),
  grassTuft: row('tuft', [0.6, 1.25], { ground: 0.95, lean: 0.35, sway: 0.08, foot: 0.8 }),
  meadowA: row('meadow_a', [0.7, 1.3], { ground: 0.95, sway: 0.09, part: 0.5 }),
  meadowB: row('meadow_b', [0.7, 1.4], { ground: 0.95, sway: 0.09, part: 0.5 }),
  tall: row('tall_tuft', [0.8, 1.45], { ground: 0.6, own: 0.6, sway: 0.14 }),
  wildA: row('wild_a', [0.7, 1.15], { ground: 0.45, own: 0.95, sway: 0.09, patchM: 17 }),
  wildB: row('wild_b', [0.7, 1.15], { ground: 0.45, own: 0.95, sway: 0.09, patchM: 13 }),
  dandelionLawn: row('dandelion_lawn', [0.6, 0.95], {
    ground: 0.3,
    own: 0.9,
    sway: 0.03,
    patchM: 9,
  }),
  dandelions: row('dandelions', [0.7, 1.1], { own: 0.85, sway: 0.03, patchM: 11, lean: 0.4 }),
  clover: row('clover', [0.7, 1.05], {
    ground: 0.6,
    lean: 0.5,
    sway: 0.02,
    part: 0.5,
    foot: 0.9,
    patchM: 7,
  }),
  plantain: row('plantain', [0.7, 1.15], { sway: 0.02, patchM: 5 }),
  chamomile: row('chamomile', [0.7, 1.2], { own: 0.95, sway: 0.07, patchM: 8 }),
  weedsA: row('weeds_a', [0.55, 1.1], { ground: 0.2, sway: 0.08 }),
  weedsB: row('weeds_b', [0.55, 1.1], { ground: 0.2, sway: 0.08 }),
  nettles: row('nettles', [0.8, 1.5], { own: 0.85, sway: 0.08, patchM: 6 }),
  dock: row('dock', [0.6, 1.1], { sway: 0.06 }),
  burdock: row('burdock', [0.7, 1.35], { own: 0.95, sway: 0.05, patchM: 7 }),
  fern: row('fern', [0.8, 1.5], { own: 0.55, lean: 0.1, sway: 0.06, patchM: 9 }),
  litter: row('litter', [0.6, 1.2], { cards: 0, own: 0.62, hue: [0.95, 0.8, 2.3], sway: 0 }),
  mapleSapling: row('maple_sapling', [0.3, 0.75], {
    own: 0.42,
    lean: 0.05,
    sway: 0.08,
    patchM: 11,
  }),
  oakSapling: row('oak_sapling', [0.3, 0.9], {
    own: 0.5,
    lean: 0.05,
    sway: 0.08,
    patchM: 13,
  }),
  sunflower: row('sunflower', [0.8, 1.1], { cards: 2, lean: 0, own: 1, sway: 0.1, patchM: 23 }),
  sunflowers: row('sunflowers', [0.8, 1.1], { cards: 2, lean: 0, own: 1, sway: 0.1, patchM: 23 }),
  mallowPink: row('mallow_pink', [0.75, 1.1], {
    cards: 2,
    lean: 0,
    own: 0.95,
    sway: 0.1,
    patchM: 19,
  }),
  mallowRed: row('mallow_red', [0.75, 1.1], {
    cards: 2,
    lean: 0,
    own: 0.95,
    sway: 0.1,
    patchM: 19,
  }),
  marigolds: row('marigolds_a', [0.75, 1.1], { own: 0.95, sway: 0.03, patchM: 21 }),
  periwinkle: row('bed_a', [0.6, 0.9], { own: 0.8, sway: 0.03, patchM: 25 }),
} as const satisfies Record<string, SpeciesRow>;
export type SpeciesName = keyof typeof SPECIES;
export const SPECIES_NAMES = Object.keys(SPECIES) as SpeciesName[];

/** Drawn as rings around the player (cell-rings.ts), each with a density of its own. */
export const RINGS = ['near', 'wide', 'plants'] as const;
export type Ring = (typeof RINGS)[number];
type Mix = Partial<Record<SpeciesName, number>>;

/**
 * Sixteenths of the places of a ring that carry a species; the rest stays empty. `near`: a dense
 * carpet for the first steps, `wide`: what shows from far, `plants`: single herbs and flowers.
 */
export const MIXES: Readonly<Record<Ring, Partial<Record<Habitat, Mix>>>> = {
  near: {
    lawn: { lawn: 8, lawnTuft: 8 },
    meadow: { meadowA: 5, meadowB: 5, grassTuft: 4, lawn: 2 },
    forest: { litter: 3, lawnTuft: 4, grassTuft: 2 },
    field: { lawnTuft: 3, grassTuft: 2 },
    bank: { grassTuft: 6, tall: 2 },
    verge: { lawn: 9, lawnTuft: 5, plantain: 1, dandelionLawn: 1 },
    house: { lawnTuft: 5, grassTuft: 3, dandelionLawn: 2, lawn: 4 },
    fence: { weedsA: 2, weedsB: 2, grassTuft: 6, lawnTuft: 4 },
    crack: { lawnTuft: 1 },
  },
  wide: {
    lawn: { lawn: 6, lawnTuft: 4, clover: 2 },
    meadow: { meadowA: 6, meadowB: 6, tall: 2, wildA: 1, wildB: 1 },
    forest: { fern: 3, litter: 3, grassTuft: 4, weedsA: 1 },
    field: { grassTuft: 4, dock: 1 },
    bank: { tall: 6, grassTuft: 4 },
    verge: { lawnTuft: 6, grassTuft: 3, plantain: 1 },
    house: { grassTuft: 5, dock: 1, weedsA: 1 },
    fence: { weedsA: 4, weedsB: 4, tall: 2, nettles: 2, grassTuft: 2 },
  },
  plants: {
    lawn: { dandelions: 3, dandelionLawn: 2, clover: 3, plantain: 1, chamomile: 1 },
    meadow: { wildA: 4, wildB: 3, chamomile: 3, tall: 3, clover: 1 },
    forest: { fern: 4, mapleSapling: 1, oakSapling: 1, dock: 1 },
    field: { chamomile: 1, dock: 2, tall: 1, burdock: 1 },
    bank: { tall: 5, dock: 2, burdock: 1 },
    verge: { plantain: 3, dandelions: 2, chamomile: 1, dock: 1 },
    house: { nettles: 2, burdock: 1, mallowPink: 1, marigolds: 2, periwinkle: 1, dock: 1 },
    fence: {
      nettles: 4,
      burdock: 3,
      sunflower: 1,
      sunflowers: 1,
      mallowPink: 2,
      mallowRed: 1,
      tall: 2,
    },
    crack: { plantain: 1 },
  },
};

export const MIX_SLOTS = 16;
export const NOTHING = 255;

/** Species numbers of the sixteen slots of a mix. */
export function slotsOf(mix: Mix | undefined): number[] {
  const slots = Object.entries(mix ?? {}).flatMap(([name, share]) =>
    Array<number>(share).fill(SPECIES_NAMES.indexOf(name as SpeciesName)),
  );
  if (slots.length > MIX_SLOTS) throw new Error(`A mix has ${slots.length} of ${MIX_SLOTS} slots`);
  return [...slots, ...Array<number>(MIX_SLOTS - slots.length).fill(NOTHING)];
}

/** Four words per habitat and ring; every byte is the species of one slot. */
export function mixWords(): Uint32Array {
  const bytes = new Uint8Array(RINGS.length * HABITATS * MIX_SLOTS).fill(NOTHING);
  RINGS.forEach((ring, r) => {
    for (const [habitat, mix] of Object.entries(MIXES[ring]))
      bytes.set(slotsOf(mix), (r * HABITATS + HABITAT[habitat as Habitat]) * MIX_SLOTS);
  });
  return new Uint32Array(bytes.buffer);
}

export const SPECIES_VECTORS = 6;

/** What the shader reads per species, `SPECIES_VECTORS` vec4 each (see tuft-shader.ts). */
export function speciesFloats(pictures: PlantManifest['pictures']): Float32Array {
  return Float32Array.from(
    SPECIES_NAMES.flatMap(name => {
      const { picture, scale, cards, lean, ground, own, sway, patchM, part, foot, hue } =
        SPECIES[name];
      const found = pictures[picture];
      if (!found) throw new Error(`No picture «${picture}» of the plant «${name}»`);
      const { layer, rect, metres, middle, mean } = found;
      return [
        ...rect,
        ...metres,
        middle,
        layer,
        ...mean,
        ground,
        scale[0],
        scale[1] - scale[0],
        cards,
        lean,
        own,
        sway,
        patchM,
        part,
        foot,
        ...hue,
      ];
    }),
  );
}
