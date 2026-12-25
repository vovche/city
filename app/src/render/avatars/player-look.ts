// The look of the player: one choice per lane, kept in the browser, with the looks saved by older
// versions of the game brought over. No Babylon imports.
import { APPEARANCE_PANTS, APPEARANCE_SHIRTS, APPEARANCE_SKINS } from './appearance-palette';
import { PATTERN } from './crowd-pattern';
import {
  BACKS,
  GLASSES,
  HAIR_TONES,
  HAT_TONES,
  PLAYER_BODIES,
  PLAYER_BODY_KEYS,
  PRINTS,
  type PlayerBody,
} from './player-wardrobe';

export interface PlayerLook {
  body: PlayerBody;
  top: string;
  bottom: string;
  shoes: string;
  hair: string;
  hat: string;
  glasses: string;
  back: string;
  /** Indices of the palettes. */
  shirt: number;
  pants: number;
  skin: number;
  hairTone: number;
  hatTone: number;
  print: number;
}

export const DEFAULT_LOOK: PlayerLook = {
  body: 'youth',
  top: 'hoodie',
  bottom: 'jeans',
  shoes: 'sneakers',
  hair: 'messy',
  hat: 'none',
  glasses: 'none',
  back: 'backpack',
  shirt: 0,
  pants: 0,
  skin: 0,
  hairTone: 0,
  hatTone: 0,
  print: 0,
};

/** Hair styles of older saves by their number; the fourth one was a cap. */
const OLD_HAIRS = ['sidepart', 'spiky', 'long', 'sidepart', 'none'];
const OLD_CAP = 3;

/** Reads anything as a look: what is unknown, or what the body cannot wear, becomes the default. */
export function normalizeLook(value: unknown): PlayerLook {
  const saved = (value !== null && typeof value === 'object' ? value : {}) as Record<
    string,
    unknown
  >;
  const body = PLAYER_BODY_KEYS.find(key => key === saved.body) ?? DEFAULT_LOOK.body;
  const { tops, bottoms, shoes, hairs, hats } = PLAYER_BODIES[body];
  const one = (list: readonly string[], lane: keyof PlayerLook): string => {
    const usual = DEFAULT_LOOK[lane] as string;
    return list.find(item => item === saved[lane]) ?? (list.includes(usual) ? usual : list[0]!);
  };
  const index = (size: number, lane: keyof PlayerLook): number => {
    const number = saved[lane];
    if (typeof number !== 'number' || !Number.isFinite(number)) return 0;
    return Math.min(size - 1, Math.max(0, Math.trunc(number)));
  };
  const look: PlayerLook = {
    body,
    top: one(tops, 'top'),
    bottom: one(bottoms, 'bottom'),
    shoes: one(shoes, 'shoes'),
    hair: one(hairs, 'hair'),
    hat: one(hats, 'hat'),
    glasses: one(GLASSES, 'glasses'),
    back: one(BACKS, 'back'),
    shirt: index(APPEARANCE_SHIRTS.length, 'shirt'),
    pants: index(APPEARANCE_PANTS.length, 'pants'),
    skin: index(APPEARANCE_SKINS.length, 'skin'),
    hairTone: index(HAIR_TONES.length, 'hairTone'),
    hatTone: index(HAT_TONES.length, 'hatTone'),
    print: index(PRINTS.length, 'print'),
  };
  if (typeof saved.hair === 'number') {
    const style = Math.trunc(saved.hair);
    look.hair = OLD_HAIRS[style] ?? look.hair;
    if (style === OLD_CAP) look.hat = 'cap';
  }
  return look;
}

const preset = (name: string, look: Partial<PlayerLook>) => ({
  name,
  look: normalizeLook({ ...DEFAULT_LOOK, ...look }),
});
const printed = (pattern: (typeof PRINTS)[number]): number => PRINTS.indexOf(pattern);

/** One-tap looks. */
export const LOOK_PRESETS: readonly { name: string; look: PlayerLook }[] = [
  preset('Щодня', {}),
  preset('Котик', {
    body: 'girl13', top: 'oversize', bottom: 'jeans', hair: 'long', hat: 'catears', back: 'catpack',
    shirt: 7, pants: 1, hairTone: 5, hatTone: 5, print: printed(PATTERN.cat),
  }),
  preset('Спорт', {
    top: 'tee', bottom: 'shorts', hair: 'crop', hat: 'headphones', back: 'none',
    shirt: 1, pants: 7, print: printed(PATTERN.bolt), hatTone: 5,
  }),
  preset('67', {
    body: 'boy', top: 'oversize', bottom: 'baggy', hair: 'curly', hat: 'none', back: 'none',
    shirt: 6, pants: 2, print: printed(PATTERN.sixSeven),
  }),
  preset('Вишиванка', {
    body: 'girl', top: 'shirt', bottom: 'skirt', shoes: 'flats', hair: 'pigtails', back: 'none',
    shirt: 8, pants: 1, hairTone: 3, print: printed(PATTERN.embroidery),
  }),
]; // prettier-ignore

export function randomLook(random: () => number = Math.random): PlayerLook {
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const index = (list: readonly unknown[]): number => Math.floor(random() * list.length);
  const body = pick(PLAYER_BODY_KEYS);
  const wardrobe = PLAYER_BODIES[body];
  return {
    body,
    top: pick(wardrobe.tops),
    bottom: pick<string>(wardrobe.bottoms),
    shoes: pick(wardrobe.shoes),
    hair: pick(wardrobe.hairs),
    hat: random() < 0.5 ? 'none' : pick(wardrobe.hats),
    glasses: random() < 0.7 ? 'none' : pick(GLASSES),
    back: pick(BACKS),
    shirt: index(APPEARANCE_SHIRTS),
    pants: index(APPEARANCE_PANTS),
    skin: index(APPEARANCE_SKINS),
    hairTone: index(HAIR_TONES),
    hatTone: index(HAT_TONES),
    print: index(PRINTS),
  };
}

const STORAGE_KEY = 'bell-appearance';
type LookStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function loadLook(storage?: LookStorage | null): PlayerLook {
  try {
    const saved = storage?.getItem(STORAGE_KEY);
    return saved ? normalizeLook(JSON.parse(saved)) : { ...DEFAULT_LOOK };
  } catch {
    return { ...DEFAULT_LOOK };
  }
}

/** Private browsing without storage still plays, it only forgets the look. */
export function saveLook(look: PlayerLook, storage?: LookStorage | null): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(look));
  } catch {
    // Nothing to do: the look lives until the page is closed.
  }
}
