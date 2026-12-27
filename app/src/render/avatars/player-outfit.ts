// Turns the civilian look or an issued service outfit into parts of the crowd renderer.
import { APPEARANCE_PANTS, APPEARANCE_SHIRTS, APPEARANCE_SKINS } from './appearance-palette';
import { WARDROBE_PALETTE_SLOTS, REGION } from './crowd-format';
import { PATTERN } from './crowd-pattern';
import { FIELD_COLORS, POLICE_COLORS, POLICE_PARTS } from './police-wardrobe';
import type { PlayerLook } from './player-look';
import {
  CIVILIAN_GLOVES_HIDE_HANDS,
  HAIR_TONES,
  HAT_TONES,
  LOOSE_HATS,
  ONE_PIECE_TOPS,
  PLAYER_BODIES,
  PRINTS,
  SHORT_TOPS,
  wardrobePart,
  type WardrobeLane,
} from './player-wardrobe';

export interface PlayerOutfit {
  parts: string[];
  palette: number[];
  pattern: number;
  patternColor: number;
}

const hex = (text: string): number => Number.parseInt(text.slice(1), 16);
const IRIS = 0x4a2f1c;
const WHITE = 0xf2f0ea;
const DARK_PRINT = 0x23262d;
const RED_THREAD = 0xc62f35;
const LIPS = [0xc8706a, 0xcf7f78, 0xba6158, 0x9c4c42, 0x7d3b35, 0x5f2c2a];
const SHOE_COLORS: Record<string, number> = { boots: 0x6b4a2f, loafers: 0x2b2d33 };

const light = (color: number): boolean =>
  ((color >> 16) & 255) * 0.3 + ((color >> 8) & 255) * 0.59 + (color & 255) * 0.11 > 150;
const accessorySlots = ['glasses', 'back', 'gloves', 'neck', 'mask', 'bag'] as const;
/** What the eyes would see from inside when they look out of the body. */
const ROUND_THE_EYES = new Set<WardrobeLane>(['glasses', 'neck', 'mask']);
const layersOverCoat = new Set<WardrobeLane>(['back', 'bag', 'neck']);

function hairPart(look: PlayerLook, hat: string): string[] {
  if (look.hair === 'none' || look.hair === 'buzz') return [];
  return [LOOSE_HATS.has(hat) ? look.hair : `${look.hair}-hat`];
}

export function outfitOf(
  look: PlayerLook,
  serviceUniform: 'police' | 'field' | null = null,
  inside = false,
  /** The player looks out of this body: it ends at the collar. */
  eyes = false,
): PlayerOutfit {
  const issued = serviceUniform !== null && PLAYER_BODIES[look.body].adult;
  const field = issued && serviceUniform === 'field';
  const colors = field ? FIELD_COLORS : POLICE_COLORS;
  const wornCoat = look.outer !== 'none';
  const onePiece = ONE_PIECE_TOPS.has(look.top);
  const top = look.top === 'none' ? 'base-top' : look.top;
  const bottom = look.bottom === 'none' ? 'base-bottom' : wardrobePart('bottom', look.bottom);
  const bareWaist =
    PLAYER_BODIES[look.body].adult && (SHORT_TOPS.has(look.top) || look.top === 'none');
  const headless = inside || eyes;
  const parts = issued
    ? headless
      ? ['hands', POLICE_PARTS.top, POLICE_PARTS.bottom, POLICE_PARTS.shoes]
      : ['head', 'hands', ...Object.values(POLICE_PARTS)]
    : [
        ...(headless ? [] : ['head']),
        ...(CIVILIAN_GLOVES_HIDE_HANDS.has(look.gloves) ? [] : ['hands']),
        wornCoat ? `${top}-under-outer` : top,
        onePiece
          ? 'swimsuit-legs'
          : bareWaist && look.bottom !== 'none'
            ? `${bottom}-bare-waist`
            : bottom,
        look.shoes === 'none' ? 'bare-feet' : look.shoes,
        ...(headless ? [] : hairPart(look, look.hat)),
        ...(headless || look.hat === 'none' ? [] : [look.hat]),
        ...(wornCoat ? [wardrobePart('outer', look.outer)] : []),
        ...accessorySlots.flatMap(slot =>
          (inside && slot !== 'gloves') ||
          (eyes && ROUND_THE_EYES.has(slot)) ||
          look[slot] === 'none'
            ? []
            : [
                wardrobePart(slot, look[slot]) +
                  (wornCoat && layersOverCoat.has(slot) ? '-over-outer' : ''),
              ],
        ),
      ];
  const color = (slot: WardrobeLane, fallback: number): number =>
    look.dyes?.[slot] ? hex(look.dyes[slot]) : fallback;
  const trim = (slot: WardrobeLane, fallback: number): number =>
    look.trims?.[slot] ? hex(look.trims[slot]) : fallback;
  const shirt = color('top', hex(APPEARANCE_SHIRTS[look.shirt]!));
  const accent = hex(HAT_TONES[look.hatTone]!);
  const prop = color('back', accent);
  const palette = Array<number>(WARDROBE_PALETTE_SLOTS).fill(DARK_PRINT);
  const pattern = field ? PATTERN.field : issued ? PATTERN.plain : PRINTS[look.print]!;
  const set = (region: number, value: number): void => {
    palette[region] = value;
  };
  set(REGION.skin, hex(APPEARANCE_SKINS[look.skin]!));
  set(REGION.shirt, issued ? colors.shirt : shirt);
  set(REGION.pants, issued ? colors.navy : color('bottom', hex(APPEARANCE_PANTS[look.pants]!)));
  set(REGION.shoes, issued ? colors.boots : color('shoes', SHOE_COLORS[look.shoes] ?? WHITE));
  set(REGION.hair, color('hair', hex(HAIR_TONES[look.hairTone]!)));
  set(REGION.accent, issued ? colors.navy : color('hat', accent));
  set(REGION.prop, prop);
  set(REGION.propTrim, trim('back', light(prop) ? DARK_PRINT : WHITE));
  set(REGION.outer, issued ? colors.navy : color('outer', shirt));
  set(REGION.iris, IRIS);
  set(REGION.lips, LIPS[look.skin]!);
  set(REGION.neckscarf, issued ? colors.navy : color('neck', accent));
  set(REGION.gloves, color('gloves', DARK_PRINT));
  set(REGION.mask, color('mask', DARK_PRINT));
  set(REGION.bag, color('bag', accent));
  set(REGION.glasses, color('glasses', DARK_PRINT));
  set(REGION.shirtTrim, issued ? WHITE : trim('top', shirt));
  set(REGION.pantsTrim, trim('bottom', palette[REGION.pants]!));
  set(REGION.shoeTrim, trim('shoes', palette[REGION.shoes]!));
  set(
    REGION.shoeSole,
    look.shoeSole ? hex(look.shoeSole) : look.shoes in SHOE_COLORS ? DARK_PRINT : WHITE,
  );
  set(REGION.shoeLaces, look.shoeLaces ? hex(look.shoeLaces) : WHITE);
  set(REGION.outerTrim, trim('outer', palette[REGION.outer]!));
  set(REGION.hatTrim, trim('hat', palette[REGION.accent]!));
  set(REGION.glovesTrim, trim('gloves', palette[REGION.gloves]!));
  set(REGION.maskTrim, trim('mask', palette[REGION.mask]!));
  set(REGION.bagTrim, trim('bag', palette[REGION.bag]!));
  set(REGION.neckTrim, trim('neck', palette[REGION.neckscarf]!));
  set(REGION.glassesLens, trim('glasses', 0xdfe8ee));
  set(
    REGION.glassesOpacity,
    Math.round((look.glassOpacity ?? (look.trims?.glasses ? 80 : 14)) * 2.55) << 16,
  );
  return {
    parts,
    palette,
    pattern,
    patternColor: field
      ? 0x4c5138
      : pattern === PATTERN.embroidery
        ? RED_THREAD
        : light(shirt)
          ? DARK_PRINT
          : WHITE,
  };
}
