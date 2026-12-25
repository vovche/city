// Turns the chosen look into parts and colours of the crowd renderer. No Babylon imports.
import { APPEARANCE_PANTS, APPEARANCE_SHIRTS, APPEARANCE_SKINS } from './appearance-palette';
import { PATTERN } from './crowd-pattern';
import { HAIR_TONES, HAT_TONES, PRINTS } from './player-wardrobe';
import type { PlayerLook } from './player-look';

export interface PlayerOutfit {
  parts: string[];
  palette: number[];
  pattern: number;
  patternColor: number;
}

/** Hats that sit on any hair; the others press it down. */
const LIGHT_HATS = new Set(['none', 'headphones', 'catears', 'crown']);
const hex = (text: string): number => Number.parseInt(text.slice(1), 16);
const IRIS = 0x4a2f1c;
const WHITE = 0xf2f0ea;
const DARK_PRINT = 0x23262d;
const RED_THREAD = 0xc62f35;
const LIPS = [0xc8706a, 0xcf7f78, 0xba6158, 0x9c4c42, 0x7d3b35, 0x5f2c2a];
const SHOE_COLORS: Record<string, number> = { boots: 0x6b4a2f, loafers: 0x2b2d33 };

const light = (color: number): boolean =>
  ((color >> 16) & 255) * 0.3 + ((color >> 8) & 255) * 0.59 + (color & 255) * 0.11 > 150;

export function outfitOf(look: PlayerLook): PlayerOutfit {
  const parts = ['head', look.top, look.bottom, look.shoes];
  if (look.hair !== 'none') parts.push(LIGHT_HATS.has(look.hat) ? look.hair : `${look.hair}-hat`);
  if (look.hat !== 'none') parts.push(look.hat);
  if (look.glasses !== 'none') parts.push(`glasses-${look.glasses}`);
  if (look.back !== 'none') parts.push(look.back);
  const chosen = hex(APPEARANCE_SHIRTS[look.shirt]!);
  // The colour goes to what is seen: the jacket, with a white tee under it.
  const shirt = look.top === 'jacket' ? WHITE : chosen;
  const accent = hex(HAT_TONES[look.hatTone]!);
  const pattern = PRINTS[look.print]!;
  const contrast = light(shirt) ? DARK_PRINT : WHITE;
  return {
    parts,
    palette: [
      hex(APPEARANCE_SKINS[look.skin]!),
      shirt,
      hex(APPEARANCE_PANTS[look.pants]!),
      SHOE_COLORS[look.shoes] ?? WHITE,
      hex(HAIR_TONES[look.hairTone]!),
      accent,
      accent,
      light(accent) ? DARK_PRINT : WHITE,
      chosen,
      IRIS,
      LIPS[look.skin]!,
      accent,
    ],
    pattern,
    patternColor: pattern === PATTERN.embroidery ? RED_THREAD : contrast,
  };
}
