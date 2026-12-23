// Natural hair colours and palette-to-appearance mapping for NPC pedestrians.
// Players keep protocol AppearanceIndices hair index; NPCs use the same tintable
// renderer with baked body variants and deterministic look variants (a/b).
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { appearanceFromIndices, type Appearance } from './appearance';
import type { PeopleVariant } from './people-variants';

export type NpcLook = 'a' | 'b';

const DEFAULT_HAIR = '#3a2a1a';
export const HAIR_COLORS: Readonly<Record<string, string>> = {
  black: '#1c1714',
  dark: '#2e2118',
  brown: '#4a2f1e',
  chestnut: '#5c3a22',
  blond: '#9a7a45',
  light: '#b89355',
  auburn: '#6b3320',
  grey: '#8a8884',
  silver: '#c0bdb6',
};

export function hairColorFromName(name: string): Color3 {
  return Color3.FromHexString(HAIR_COLORS[name] ?? DEFAULT_HAIR);
}

/** Renderer appearance for one baked NPC variant look (a = npc palette, b = alt palette). */
export function npcAppearanceFor(variant: PeopleVariant, look: NpcLook): Appearance {
  const palette = look === 'a' ? variant.npc : variant.alt;
  const lookIndices = {
    shirt: palette.shirt,
    pants: palette.pants,
    skin: palette.skin,
    hair: variant.defaultHairStyle,
  };
  const appearance = appearanceFromIndices(lookIndices);
  const hairName = look === 'a' ? variant.defaultHairColor : variant.alt.hair;
  appearance.hair = hairColorFromName(hairName);
  return appearance;
}
