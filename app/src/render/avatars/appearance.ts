// Appearance indices shared by the editor, the own body and the pedestrians.
import { Color3 } from '@babylonjs/core/Maths/math.color';

/** The saved look: one palette index per lane; `hair` picks a style, not a colour. */
export interface AppearanceIndices {
  shirt: number;
  pants: number;
  skin: number;
  hair: number;
}

/** Shirt palette. Hex sRGB. */
export const APPEARANCE_SHIRTS = [
  '#2b6cb0',
  '#e53e3e',
  '#ed8936',
  '#ecc94b',
  '#38a169',
  '#319795',
  '#805ad5',
  '#d53f8c',
  '#edf2f7',
  '#1a202c',
] as const;

/** Trouser colour palette, index 0 = today's look. Hex sRGB. */
export const APPEARANCE_PANTS = [
  '#2d3748',
  '#2b6cb0',
  '#4a5568',
  '#744210',
  '#276749',
  '#9c4221',
  '#e2c9a2',
  '#111111',
] as const;

/** Skin tone palette, index 0 = today's look. Hex sRGB. */
export const APPEARANCE_SKINS = [
  '#f2c89b',
  '#ffe0bd',
  '#e8b08a',
  '#c68642',
  '#8d5524',
  '#5c3a21',
] as const;

/**
 * Hair styles, index 0 = today's look (flat-top). Not colours: the style
 * index picks a blocky hair builder variant (flat-top, spiky, long, cap, none).
 */
export const APPEARANCE_HAIRS = ['flat-top', 'spiky', 'long', 'cap', 'none'] as const;

export interface Appearance {
  shirt: Color3;
  pants: Color3;
  skin: Color3;
  hair: Color3;
}

/** Hair colour for every style; the cap borrows the shirt colour instead. */
const HAIR_BROWN = '#3a2a1a';

export const DEFAULT_APPEARANCE: AppearanceIndices = { shirt: 0, pants: 0, skin: 0, hair: 0 };

/** Clamp every lane into its palette; garbage becomes 0 = today's look. */
export function normalizeAppearance(value: unknown): AppearanceIndices {
  const record =
    value !== null && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  const pick = (field: unknown, size: number): number => {
    if (typeof field !== 'number' || !Number.isFinite(field)) return 0;
    const index = Math.trunc(field);
    if (index < 0) return 0;
    if (index >= size) return size - 1;
    return index;
  };
  return {
    shirt: pick(record?.shirt, APPEARANCE_SHIRTS.length),
    pants: pick(record?.pants, APPEARANCE_PANTS.length),
    skin: pick(record?.skin, APPEARANCE_SKINS.length),
    hair: pick(record?.hair, APPEARANCE_HAIRS.length),
  };
}

/** Index 0 renders today's look: blue shirt, dark trousers, flat-top hair. */
export function appearanceFromIndices(indices: AppearanceIndices): Appearance {
  const at = normalizeAppearance(indices);
  return {
    shirt: Color3.FromHexString(APPEARANCE_SHIRTS[at.shirt]!),
    pants: Color3.FromHexString(APPEARANCE_PANTS[at.pants]!),
    skin: Color3.FromHexString(APPEARANCE_SKINS[at.skin]!),
    hair: Color3.FromHexString(HAIR_BROWN),
  };
}

export interface AppearancePreset {
  name: string;
  indices: AppearanceIndices;
}

/** One-tap looks: everyday, sport, forest walk, evening. */
export const APPEARANCE_PRESETS: readonly AppearancePreset[] = [
  { name: 'Щодня', indices: { shirt: 0, pants: 0, skin: 0, hair: 0 } },
  { name: 'Спорт', indices: { shirt: 1, pants: 7, skin: 1, hair: 1 } },
  { name: 'Ліс', indices: { shirt: 4, pants: 3, skin: 2, hair: 2 } },
  { name: 'Вечір', indices: { shirt: 9, pants: 6, skin: 3, hair: 3 } },
];

/** Random valid indices; every lane can differ from the given one. */
export function randomAppearance(random: () => number = Math.random): AppearanceIndices {
  const roll = (size: number): number => Math.floor(random() * size);
  return {
    shirt: roll(APPEARANCE_SHIRTS.length),
    pants: roll(APPEARANCE_PANTS.length),
    skin: roll(APPEARANCE_SKINS.length),
    hair: roll(APPEARANCE_HAIRS.length),
  };
}

const STORAGE_KEY = 'bell-appearance';

interface AppearanceStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Load the saved look; unknown or missing data means today's look. */
export function loadAppearance(storage?: AppearanceStorage | null): AppearanceIndices {
  if (!storage) return { ...DEFAULT_APPEARANCE };
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_APPEARANCE };
    return normalizeAppearance(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_APPEARANCE };
  }
}

/** Persist the current look; storage failures (private mode) are ignored. */
export function saveAppearance(
  indices: AppearanceIndices,
  storage?: AppearanceStorage | null,
): void {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(normalizeAppearance(indices)));
  } catch {
    // Browsing without storage still plays with today's look.
  }
}
