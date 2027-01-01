// What a material name of the map looks like: which scanned surface it is made of, its colour,
// and how the shader treats it. Pure tables.
import { GROUND_RULES } from './look-rules-ground';
import {
  LIMED_POLE,
  ROCK,
  TRAIT_OF,
  WALL_RULES,
  drawnWall,
  facadeRule,
  isGilded,
  paneFrame,
} from './look-rules-walls';
import { LOOK_KIND, SURFACE_TRAIT, type LookRule, type RuleRow } from './look-kinds';
import { SHOP_SHEET } from './shop-sheet';
import type { PageLook } from './page-format';

const PLAIN: LookRule = {
  kind: LOOK_KIND.surface,
  surface: 'plaster_smooth',
  tone: 'paint',
  rough: 0.88,
};

/** Pictures of walls and roofs in old packages that a scanned surface replaces. */
const REPAINTED = /^(roof|house_brick|brick_|panel_gray|glass|window_glass)/;
/** Models since the renderer of 2026 name their paint: `<surface>__<rrggbb>`. */
const PAINTED = /^(.+)__([0-9a-f]{6})$/;
const UNPAINTED = 0xffffff;
/**
 * Paint without coordinates of its own: floors that people walk on, `floor_<surface>__<rrggbb>`
 * (drive/surface-arrays.ts), and light models seen from afar, `far_<surface>__<rrggbb>`.
 */
const UNLAID = /^(floor|far)_/;
/** Names of the model kit that are no scans: what they are made of here. */
const STAND_IN: Readonly<Record<string, string>> = {
  plain: 'metal_painted',
  cliff_rock: 'limestone_rock',
  gold: 'metal_painted',
};
/** Walls that nobody lays flat: under one's feet the same stone is a trodden court. */
const UNDERFOOT: Readonly<Record<string, string>> = { stone_rubble: 'cobble_field' };
/** Mirrors of new models: smooth enough to show the sky, too old to show it sharply. */
const LEAF_GOLD_ROUGH = 0.24;

const linear = (byte: number): number => {
  const v = byte / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

function find(rules: readonly RuleRow[], name: string): LookRule | null {
  for (const [names, surface, tone, rough, kind = LOOK_KIND.surface] of rules)
    if (names.test(name)) return { kind, surface, tone, rough };
  return null;
}

type Named = Pick<PageLook, 'name' | 'image'> & Partial<Pick<PageLook, 'rough'>>;

function paintedRule(surface: string, rgb: number, rough: number): LookRule {
  const colour = [linear(rgb >> 16), linear((rgb >> 8) & 255), linear(rgb & 255)] as const;
  const tone = rgb === UNPAINTED ? 'scan' : colour;
  const facade = facadeRule(surface, tone);
  if (facade) return facade;
  if (surface.startsWith('glass'))
    return { kind: LOOK_KIND.glass, surface, tone: colour, rough: 0.06, ownUv: true };
  const gilded = surface === 'gold' || (surface === 'metal_painted' && isGilded(colour));
  return {
    kind: gilded ? LOOK_KIND.metal : LOOK_KIND.surface,
    surface: STAND_IN[surface] ?? surface,
    tone,
    rough: gilded ? LEAF_GOLD_ROUGH : rough,
    ownUv: true,
  };
}

function baseRule({ name, image, rough = 0.88 }: Named): LookRule {
  const painted = PAINTED.exec(name);
  if (painted) {
    const surface = painted[1]!.replace(UNLAID, '');
    const rule = paintedRule(surface, Number.parseInt(painted[2]!, 16), rough);
    // They lie in the tile, which keeps no coordinates for them: the scan follows the map.
    if (surface === painted[1]) return rule;
    const walked = name.startsWith('floor_') ? UNDERFOOT[surface] : undefined;
    return { ...rule, surface: walked ?? rule.surface, ownUv: false };
  }
  const lying = find(GROUND_RULES, name);
  if (lying) return lying;
  const drawn = drawnWall(name);
  if (drawn) return drawn;
  // Boards of the game, and those a map brings along: both are lit after dark.
  if (image === SHOP_SHEET || (image && name === 'shop_sign'))
    return { ...PLAIN, kind: LOOK_KIND.picture, rough, trait: SURFACE_TRAIT.shop };
  if (image && !REPAINTED.test(name))
    return {
      ...PLAIN,
      kind: LOOK_KIND.picture,
      trait: name === 'river_atlas' ? SURFACE_TRAIT.leaf : SURFACE_TRAIT.plain,
    };
  const rule = find(WALL_RULES, name) ?? PLAIN;
  return name === LIMED_POLE ? { ...rule, trait: SURFACE_TRAIT.limed } : rule;
}

export function lookRule(look: Named): LookRule {
  const rule = baseRule(look);
  // Landmarks are cared for: no rust and no moss on their roofs.
  const tended = /^(church|landmark)_/.test(look.name) && /^roof_/.test(rule.surface);
  return {
    ...rule,
    trait:
      rule.trait ??
      (ROCK.test(look.name) ? SURFACE_TRAIT.rock : undefined) ??
      (rule.kind === LOOK_KIND.surface && !tended ? (TRAIT_OF[rule.surface] ?? 0) : 0),
    relief: rule.relief ?? (rule.kind === LOOK_KIND.glass ? paneFrame(look.name) : 1),
  };
}
