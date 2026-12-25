// What the player can choose from: the bodies, what each of them can wear, and the colours.
// No Babylon imports.
import { PATTERN } from './crowd-pattern';

/** Every name but `none` is a part of public/people/player/<body>.bin. */
interface Wardrobe {
  heightM: number;
  tops: readonly string[];
  bottoms: readonly string[];
  shoes: readonly string[];
  hairs: readonly string[];
  hats: readonly string[];
}
const TOPS = ['tee', 'hoodie', 'oversize', 'longsleeve', 'jacket', 'shirt'];
const SHOES = ['sneakers', 'boots', 'loafers', 'flats'];
const SHORT_HAIR = ['messy', 'sidepart', 'spiky', 'curly', 'crop', 'afro', 'long', 'none'];
const LONG_HAIR = ['long', 'ponytail', 'pigtails', 'bob', 'wavy', 'bun', 'curly', 'crop'];
const HATS = ['none', 'cap', 'beanie', 'bucket', 'headphones', 'catears', 'crown', 'sunhat'];

export const PLAYER_BODIES = {
  youth: {
    heightM: 1.66,
    tops: TOPS,
    bottoms: ['jeans', 'baggy', 'cargo', 'sweatpants', 'shorts'],
    shoes: SHOES,
    hairs: SHORT_HAIR,
    hats: HATS,
  },
  girl13: {
    heightM: 1.6,
    tops: TOPS,
    bottoms: ['jeans', 'baggy', 'skirt', 'leggings', 'sweatpants', 'shorts'],
    shoes: SHOES,
    hairs: LONG_HAIR,
    hats: HATS,
  },
  boy: {
    heightM: 1.3,
    tops: TOPS,
    bottoms: ['jeans', 'baggy', 'sweatpants', 'shorts'],
    shoes: SHOES,
    hairs: SHORT_HAIR,
    hats: HATS,
  },
  girl: {
    heightM: 1.3,
    tops: TOPS,
    bottoms: ['jeans', 'baggy', 'skirt', 'leggings', 'sweatpants', 'shorts'],
    shoes: SHOES,
    hairs: LONG_HAIR,
    hats: HATS,
  },
} as const satisfies Record<string, Wardrobe>;
export type PlayerBody = keyof typeof PLAYER_BODIES;
export const PLAYER_BODY_KEYS = Object.keys(PLAYER_BODIES) as PlayerBody[];

/** The bodies of small children never fight and never pull anybody out of a car. */
export const playsRough = (body: PlayerBody): boolean => body === 'youth' || body === 'girl13';

export const HAIR_TONES = [
  '#4a2f1e', '#1c1714', '#8a5a2e', '#c79a55', '#e3c98f', '#8d3f20', '#d65a92', '#3f7fc4', '#8a8884',
] as const; // prettier-ignore
export const HAT_TONES = [
  '#d9473f', '#2f4a73', '#f2c545', '#4b7f58', '#efe3c4', '#23262d', '#e48fb0', '#8a63c2',
] as const; // prettier-ignore
export const GLASSES = ['none', 'round', 'square', 'aviator'] as const;
export const BACKS = ['none', 'backpack', 'catpack', 'cape', 'wings'] as const;
/** What is drawn on the chest of tops without buttons. */
export const PRINTS = [
  PATTERN.plain,
  PATTERN.star,
  PATTERN.heart,
  PATTERN.bolt,
  PATTERN.cat,
  PATTERN.smile,
  PATTERN.sixSeven,
  PATTERN.stripes,
  PATTERN.embroidery,
] as const;
