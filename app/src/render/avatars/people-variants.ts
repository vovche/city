// Everybody who can walk by: a body shape of the packed crowd, a height, and two colourings.
// No Babylon imports.
export type PeopleCategory =
  'woman' | 'man' | 'teenGirl' | 'teenBoy' | 'girl' | 'boy' | 'oldWoman' | 'oldMan';

/** Bodies in public/people/crowd, baked from tools/people/crowd/cast.ts, with their height, m. */
export const PEOPLE_SHAPES = {
  womanSlim: 1.68,
  womanFull: 1.62,
  manSlim: 1.8,
  manFull: 1.78,
  teenGirl: 1.55,
  teenBoy: 1.66,
  girl: 1.2,
  boy: 1.22,
  oldWoman: 1.57,
  oldMan: 1.72,
} as const;
export type PeopleShape = keyof typeof PEOPLE_SHAPES;

/** Skin: an index into APPEARANCE_SKINS; hair: a key of HAIR_COLORS. */
export interface PeopleColors {
  readonly skin: number;
  readonly hair: string;
}
export interface PeopleVariant {
  readonly id: number;
  readonly category: PeopleCategory;
  readonly shape: PeopleShape;
  readonly heightM: number;
  readonly npc: PeopleColors;
  readonly alt: PeopleColors;
}

type Row = [PeopleCategory, PeopleShape, number, skin: number, hair: string, altHair: string];
const ROWS: readonly Row[] = [
  ['woman', 'womanSlim', 1.617, 0, 'brown', 'chestnut'],
  ['woman', 'womanFull', 1.724, 2, 'black', 'dark'],
  ['woman', 'womanFull', 1.56, 0, 'dark', 'brown'],
  ['woman', 'womanSlim', 1.752, 1, 'light', 'chestnut'],
  ['woman', 'womanSlim', 1.625, 3, 'black', 'dark'],
  ['woman', 'womanFull', 1.622, 2, 'chestnut', 'blond'],
  ['man', 'manSlim', 1.806, 0, 'dark', 'brown'],
  ['man', 'manFull', 1.895, 2, 'black', 'dark'],
  ['man', 'manFull', 1.702, 2, 'brown', 'chestnut'],
  ['man', 'manFull', 1.764, 0, 'grey', 'silver'],
  ['man', 'manSlim', 1.918, 1, 'auburn', 'dark'],
  ['man', 'manSlim', 1.771, 3, 'black', 'dark'],
  ['teenGirl', 'teenGirl', 1.508, 0, 'blond', 'light'],
  ['teenGirl', 'teenGirl', 1.597, 2, 'dark', 'brown'],
  ['teenGirl', 'teenGirl', 1.457, 1, 'brown', 'chestnut'],
  ['teenGirl', 'teenGirl', 1.575, 3, 'black', 'dark'],
  ['teenBoy', 'teenBoy', 1.65, 0, 'brown', 'chestnut'],
  ['teenBoy', 'teenBoy', 1.758, 2, 'black', 'dark'],
  ['teenBoy', 'teenBoy', 1.587, 2, 'dark', 'brown'],
  ['teenBoy', 'teenBoy', 1.705, 1, 'blond', 'light'],
  ['girl', 'girl', 1.122, 0, 'light', 'chestnut'],
  ['girl', 'girl', 1.225, 1, 'dark', 'brown'],
  ['boy', 'boy', 1.15, 0, 'brown', 'chestnut'],
  ['boy', 'boy', 1.284, 2, 'black', 'dark'],
  ['oldWoman', 'oldWoman', 1.551, 1, 'silver', 'grey'],
  ['oldWoman', 'oldWoman', 1.584, 2, 'grey', 'silver'],
  ['oldMan', 'oldMan', 1.7, 1, 'silver', 'grey'],
  ['oldMan', 'oldMan', 1.752, 2, 'grey', 'silver'],
];

export const PEOPLE_VARIANTS: readonly PeopleVariant[] = ROWS.map(
  ([category, shape, heightM, skin, hair, altHair], id) => ({
    id,
    category,
    shape,
    heightM,
    npc: { skin, hair },
    alt: { skin, hair: altHair },
  }),
);
