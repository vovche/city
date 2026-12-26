// Dresses a pedestrian: which hair, hat, clothes and things, in which colours. No Babylon imports.
import { seasonNow } from '../../season/state';
import { APPEARANCE_SKINS } from './appearance-palette';
import type { ShapePieces } from './crowd-format';
import { PATTERN } from './crowd-pattern';
import { HAIR_COLORS, type NpcLook } from './people-looks';
import type { PeopleCategory, PeopleVariant } from './people-variants';
import { personRoll, type Habit } from '../pedestrian-traits';

export interface CrowdOutfit {
  /** Names of ShapePieces.parts. */
  parts: string[];
  /** Props for the first and the second anchor. */
  props: string[];
  /** Colours of REGION.skin … REGION.neckscarf, 0xrrggbb. */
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
const COATS = [0x3d5a80, 0x7a5c3e, 0x4a5d4a, 0x2d3142, 0xa8553a, 0x8d99ae, 0x5b3758, 0xc8a165];
const EYES = [0x4a2f1c, 0x5b4024, 0x4f6b3a, 0x3f6f94, 0x6b7f8c];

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
  top: 26,
  bottom: 27,
  whichShoes: 28,
  coat: 29,
  eyes: 36,
  neck: 37,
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
const HATS = [
  'cap', 'bucket', 'sunhat', 'beanie', 'catears', 'flatcap', 'scarf', 'wreath',
]; // prettier-ignore
/** By winter: warm hats, coats and long trousers. */
const WINTER_HATS = ['beanie', 'beanie', 'scarf', 'flatcap'];
const WINTER_TOPS = ['jacket', 'jacket', 'jacket', 'hoodie'];
const WINTER_BOTTOMS = ['jeans', 'baggy', 'cargo', 'sweatpants'];
/** Hats that sit on top of any hair. */
const LIGHT_HATS = new Set(['wreath', 'catears']);
const TOPS = ['tee', 'shirt', 'longsleeve', 'hoodie', 'oversize', 'jacket'];
const BOTTOMS = ['jeans', 'skirt', 'leggings', 'baggy', 'cargo', 'shorts', 'sweatpants'];
const SPORTY = new Set(['tee', 'oversize', 'shorts', 'leggings', 'sweatpants']);
const SHOE_KINDS = ['sneakers', 'flats', 'loafers'];
const NOT_HAIR = new Set([
  ...HATS, ...TOPS, ...BOTTOMS, ...SHOE_KINDS,
  'head', 'glasses', 'headphones', 'backpack', 'neckscarf',
]); // prettier-ignore
const DRESS_SHARE = 0.55;
const CHILD_PRINTS = [PATTERN.star, PATTERN.heart, PATTERN.cat, PATTERN.smile, PATTERN.bolt];
const TEEN_PRINTS = [PATTERN.sixSeven, PATTERN.bolt, PATTERN.star, PATTERN.cat, PATTERN.smile];
/** Heads grow slower than bodies, and a slightly larger one reads better from across the street. */
const HEAD_SCALE: Partial<Record<PeopleCategory, number>> = { girl: 1.04, boy: 1.04 };
const HEAD_SCALE_DEFAULT = 1.03;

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

const SKIN_LIPS = [0xc8706a, 0xcf7f78, 0xba6158, 0x9c4c42, 0x7d3b35, 0x5f2c2a];

/** What somebody has on, as names of parts. */
function choose(person: DressedAs, has: (part: string) => boolean, names: string[]) {
  const { id, variant, habit, running, evening } = person;
  const { category } = variant;
  const roll = (salt: number): number => personRoll(id, salt);
  const own = (list: readonly string[]): string[] => {
    const all = list.filter(has);
    const light = all.filter(name => SPORTY.has(name));
    return running && light.length > 0 ? light : all;
  };
  const winter = seasonNow.winter;
  const hats = (winter ? WINTER_HATS : HATS).filter(has);
  const share = winter
    ? 0.95
    : running || evening
      ? HAT_SHARE[category] * 0.4
      : HAT_SHARE[category];
  const hat =
    habit !== 'headphones' && hats.length > 0 && roll(SALT.hat) < share
      ? pick(hats, roll(SALT.whichHat))
      : null;
  const covers = hat !== null && !LIGHT_HATS.has(hat);
  const hair = names.filter(name => !NOT_HAIR.has(name) && name.endsWith('-hat') === covers);
  // Skirts take turns with everything else: half of those who can wear one do.
  const skirt = !winter && !running && has('skirt') && roll(SALT.skirt) < 0.5;
  return {
    hat,
    // A kerchief hides the hair.
    hair: hat === 'scarf' || hair.length === 0 ? null : pick(hair, roll(SALT.hair)),
    top: pick(winter ? WINTER_TOPS.filter(has) : own(TOPS), roll(SALT.top)),
    bottom: skirt
      ? 'skirt'
      : pick(
          winter ? WINTER_BOTTOMS.filter(has) : own(BOTTOMS.filter(b => b !== 'skirt')),
          roll(SALT.bottom),
        ),
    shoes: running ? 'sneakers' : pick(own(SHOE_KINDS), roll(SALT.whichShoes)),
  };
}

export function dress(person: DressedAs, shape: ShapePieces): CrowdOutfit {
  const { id, variant, look, habit, running } = person;
  const { category } = variant;
  const roll = (salt: number): number => personRoll(id, salt);
  const has = (part: string): boolean => part in shape.parts;
  const old = category.startsWith('old');
  const teen = category.startsWith('teen');
  const child = category === 'girl' || category === 'boy';

  const { hat, hair, top, bottom, shoes } = choose(person, has, Object.keys(shape.parts));
  const parts = ['head', top, bottom, shoes];
  if (hair) parts.push(hair);
  if (hat) parts.push(hat);
  if (has('glasses') && roll(SALT.glasses) < (old ? 0.5 : 0.22)) parts.push('glasses');
  if (habit === 'headphones' && has('headphones')) parts.push('headphones');
  if (habit === 'backpack' && has('backpack')) parts.push('backpack');
  if (top !== 'hoodie' && !running && has('neckscarf') && roll(SALT.neck) < 0.16)
    parts.push('neckscarf');

  const colors = look === 'a' ? variant.npc : variant.alt;
  const embroidered =
    !running && ['shirt', 'longsleeve'].includes(top) && roll(SALT.pattern) > 0.78;
  const shirt = embroidered ? 0xf4f1ea : pick(old ? OLD_SHIRTS : SHIRTS, roll(SALT.shirt));
  // A top and a skirt of one colour are a dress.
  const isDress = bottom === 'skirt' && top !== 'jacket' && roll(SALT.skirt) < 0.5 * DRESS_SHARE;
  const hatColors = hat === 'scarf' ? SCARVES : hat === 'flatcap' ? FLAT_CAPS : HAT_CLOTH;
  const hatColor = hat === 'sunhat' ? 0xe6cf98 : pick(hatColors, roll(SALT.accent));
  const palette = [
    hex(APPEARANCE_SKINS[colors.skin]!),
    shirt,
    isDress ? shirt : pick(bottom === 'skirt' ? PANTS.concat(BRIGHT) : PANTS, roll(SALT.pants)),
    pick(SHOES, roll(SALT.shoes)),
    hex(HAIR_COLORS[colors.hair] ?? HAIR_COLORS.brown!),
    hatColor,
    pick(BRIGHT, roll(SALT.prop)),
    pick(BRIGHT, (roll(SALT.prop) + 0.2 + 0.6 * roll(SALT.propTrim)) % 1),
    pick(COATS, roll(SALT.coat)),
    pick(EYES, roll(SALT.eyes)),
    SKIN_LIPS[colors.skin]!,
    pick(SCARVES, roll(SALT.coat)),
  ];

  let pattern: number = PATTERN.plain;
  if (embroidered) pattern = PATTERN.embroidery;
  else if (roll(SALT.pattern) < 0.6) {
    const printed = ['tee', 'oversize', 'longsleeve', 'hoodie'].includes(top);
    const kinds: readonly number[] = isDress
      ? [PATTERN.dots, PATTERN.dots, PATTERN.stripes, PATTERN.plaid]
      : child && printed
        ? CHILD_PRINTS
        : teen && printed
          ? TEEN_PRINTS
          : top === 'shirt'
            ? [PATTERN.plaid, PATTERN.stripes, PATTERN.dots]
            : [PATTERN.stripes, PATTERN.block, PATTERN.emblem, PATTERN.stripes];
    pattern = pick(kinds, roll(SALT.pattern) / 0.6);
  }
  const contrast = embroidered
    ? EMBROIDERY
    : [0xf6f2e8, shade(shirt, 0.55), pick(SHIRTS, roll(SALT.patternColor))];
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
    girth: 1 + (roll(SALT.girth) - 0.4) * (child ? 0.05 : 0.08),
    stoop: old ? 0.1 + 0.08 * roll(SALT.girth) : 0,
  };
}
