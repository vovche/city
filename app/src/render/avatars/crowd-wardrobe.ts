// Dresses a pedestrian: which hair, hat, clothes and things, in which colours. No Babylon imports.
import { APPEARANCE_SKINS } from './appearance-palette';
import type { VariantPieces } from './crowd-format';
import { HAIR_COLORS, type NpcLook } from './people-looks';
import type { PeopleCategory, PeopleVariant } from './people-variants';
import { personRoll, type Habit } from '../pedestrian-traits';

/** What is printed or woven on the top; the numbers are read by crowd-material.ts. */
export const PATTERN = {
  plain: 0,
  stripes: 1,
  plaid: 2,
  dots: 3,
  block: 4,
  emblem: 5,
  /** Vyshyvanka: an embroidered shirt front. */
  embroidery: 6,
} as const;

export interface CrowdOutfit {
  /** Names of VariantPieces.parts to draw with the body. */
  parts: string[];
  /** Props for the first and the second anchor. */
  props: string[];
  /** Colours of REGION.skin … REGION.propTrim, 0xrrggbb. */
  palette: number[];
  pattern: number;
  patternColor: number;
  scale: number;
  headScale: number;
  girth: number;
  stoop: number;
}

const SHIRTS = [
  0xd9473f, 0xf08a3c, 0xf2c545, 0x4fa862, 0x2f9c95, 0x3f7fc4, 0x274a7a, 0x7d5bb5, 0xd65a92,
  0xf0ece2, 0xb9d3e6, 0xe9b7a7, 0x8a9a5b, 0x9c3f4c, 0x54606e, 0xcfd6c4,
];
const PANTS = [0x33415c, 0x2f5d95, 0x4c5563, 0x8a6b46, 0x5a6650, 0xc9b48d, 0x262a33, 0x74879c];
const OLD_SHIRTS = [0x7f8fa3, 0x9c7f6a, 0x8b5e6b, 0x6d8471, 0xc7b79a, 0x59708c, 0xb0889c, 0xe6dfcf];
const SHOES = [0xf3f1ec, 0x2b2d33, 0x7a4b2c, 0xd8493f, 0x3c6fae, 0xb9bec6];
const BRIGHT = [0xe0423c, 0xf4b73a, 0x3f8fd0, 0x54ad5f, 0xe871a4, 0x8a63c2, 0xf58242, 0x35b0a5];
const HAT_CLOTH = [0x2f4a73, 0xd9473f, 0xefe3c4, 0x4b7f58, 0xf2c545, 0x5b5f66, 0xe48fb0, 0x3c9cc0];
const FLAT_CAPS = [0x5e5347, 0x4a5058, 0x6b5b45, 0x3d4552];
const SCARVES = [0xd8443e, 0xf0e3d0, 0x3f77b5, 0x3f9a6b, 0xc9518c, 0xe8a33d];
const EMBROIDERY = [0xc62f35, 0x2c4f94, 0x23262d, 0xb23a3a];
const TIGHTS_SHADE = 0.86;

const SALT = {
  shirt: 10,
  pants: 11,
  shoes: 12,
  accent: 13,
  prop: 14,
  propTrim: 15,
  pattern: 16,
  patternColor: 17,
  hat: 18,
  whichHat: 19,
  hair: 20,
  skirt: 21,
  glasses: 22,
  height: 23,
  girth: 24,
  bagHand: 25,
} as const;

/** Share of people in a hat by day. */
const HAT_SHARE: Record<PeopleCategory, number> = {
  woman: 0.24,
  man: 0.3,
  teenGirl: 0.25,
  teenBoy: 0.42,
  girl: 0.45,
  boy: 0.5,
  oldWoman: 0.8,
  oldMan: 0.7,
};
const HATS = ['cap', 'panama', 'straw', 'flatcap', 'scarf', 'wreath'];
/** Hair that would stick out through a hat. */
const TALL_HAIR = new Set(['curly', 'quiff', 'bun']);
const NOT_HAIR = new Set([...HATS, 'glasses', 'headphones', 'backpack', 'dress', 'skirt']);
/** Heads grow slower than bodies, and a slightly larger one reads better from across the street. */
const HEAD_SCALE: Partial<Record<PeopleCategory, number>> = { girl: 1.12, boy: 1.12 };
const HEAD_SCALE_DEFAULT = 1.06;

const HABIT_PROP: Partial<Record<Habit, string>> = {
  phone: 'phone',
  call: 'phone',
  bag: 'shoppingBag',
  groceries: 'groceries',
  handbag: 'handbag',
  bouquet: 'bouquet',
  iceCream: 'iceCream',
  balloon: 'balloon',
  ball: 'ball',
  cane: 'cane',
  umbrella: 'umbrella',
};

const pick = <T>(list: readonly T[], roll: number): T => list[Math.floor(roll * list.length)]!;
const hex = (text: string): number => Number.parseInt(text.slice(1), 16);

function shade(color: number, by: number): number {
  const part = (shift: number): number => Math.round(((color >> shift) & 255) * by) << shift;
  return part(16) | part(8) | part(0);
}

export interface DressedAs {
  id: number;
  variant: PeopleVariant;
  look: NpcLook;
  habit: Habit;
  running: boolean;
  evening: boolean;
}

export function dress(person: DressedAs, pieces: VariantPieces): CrowdOutfit {
  const { id, variant, look, habit, running, evening } = person;
  const { category } = variant;
  const roll = (salt: number): number => personRoll(id, salt);
  const has = (part: string): boolean => part in pieces.parts;
  const old = category.startsWith('old');
  const child = category === 'girl' || category === 'boy';

  const hats = HATS.filter(has);
  const hatShare = running || evening ? HAT_SHARE[category] * 0.4 : HAT_SHARE[category];
  const hat =
    habit !== 'headphones' && hats.length > 0 && roll(SALT.hat) < hatShare
      ? pick(hats, roll(SALT.whichHat))
      : null;
  const styles = Object.keys(pieces.parts).filter(
    part => !NOT_HAIR.has(part) && !(hat && hat !== 'wreath' && TALL_HAIR.has(part)),
  );
  const parts: string[] = [];
  if (hat !== 'scarf' && styles.length > 0) parts.push(pick(styles, roll(SALT.hair)));
  if (hat) parts.push(hat);
  if (has('glasses') && roll(SALT.glasses) < (old ? 0.5 : 0.22)) parts.push('glasses');
  if (habit === 'headphones' && has('headphones')) parts.push('headphones');
  if (habit === 'backpack' && has('backpack')) parts.push('backpack');
  const skirtRoll = running ? 1 : roll(SALT.skirt);
  const skirt = !has('dress')
    ? null
    : skirtRoll < 0.34
      ? 'dress'
      : skirtRoll < 0.56
        ? 'skirt'
        : null;
  if (skirt) parts.push(skirt);

  const colors = look === 'a' ? variant.npc : variant.alt;
  const skin = hex(APPEARANCE_SKINS[colors.skin]!);
  const hairName = look === 'a' ? variant.defaultHairColor : variant.alt.hair;
  const embroidered = roll(SALT.pattern) > 0.9;
  const shirt = embroidered ? 0xf4f1ea : pick(old ? OLD_SHIRTS : SHIRTS, roll(SALT.shirt));
  const hatColors = hat === 'scarf' ? SCARVES : hat === 'flatcap' ? FLAT_CAPS : HAT_CLOTH;
  const palette = [
    skin,
    shirt,
    skirt ? shade(skin, TIGHTS_SHADE) : pick(PANTS, roll(SALT.pants)),
    pick(SHOES, roll(SALT.shoes)),
    hex(HAIR_COLORS[hairName] ?? HAIR_COLORS.brown!),
    pick(skirt === 'skirt' && !hat ? PANTS.concat(BRIGHT) : hatColors, roll(SALT.accent)),
    pick(BRIGHT, roll(SALT.prop)),
    pick(BRIGHT, (roll(SALT.prop) + 0.2 + 0.6 * roll(SALT.propTrim)) % 1),
  ];

  let pattern: number = PATTERN.plain;
  if (embroidered) pattern = PATTERN.embroidery;
  else if (roll(SALT.pattern) < 0.66) {
    const kinds =
      skirt === 'dress'
        ? [PATTERN.dots, PATTERN.dots, PATTERN.stripes, PATTERN.plaid]
        : child || running
          ? [PATTERN.stripes, PATTERN.emblem, PATTERN.block]
          : old
            ? [PATTERN.plaid, PATTERN.stripes]
            : [PATTERN.stripes, PATTERN.plaid, PATTERN.block, PATTERN.emblem];
    pattern = pick(kinds, roll(SALT.pattern) / 0.66);
  }
  const contrast = embroidered
    ? EMBROIDERY
    : [0xf6f2e8, shade(shirt, 0.62), pick(SHIRTS, roll(SALT.patternColor))];
  const prop = HABIT_PROP[habit];
  const height = roll(SALT.height) - 0.5;
  return {
    parts,
    props: prop ? [prop] : [],
    palette,
    pattern,
    patternColor: pick(contrast, roll(SALT.patternColor)),
    scale: 1 + height * 0.09,
    headScale: HEAD_SCALE[category] ?? HEAD_SCALE_DEFAULT,
    girth: 1 + (roll(SALT.girth) - 0.35) * (old ? 0.2 : child ? 0.08 : 0.14),
    stoop: old ? 0.1 + 0.08 * roll(SALT.girth) : 0,
  };
}
