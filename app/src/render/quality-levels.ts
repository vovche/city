export const QUALITIES = ['low', 'medium', 'high'] as const;
export type Quality = (typeof QUALITIES)[number];

export function usesHighQuality(quality: Quality): boolean {
  return quality === 'high';
}

export function isQuality(value: string): value is Quality {
  return (QUALITIES as readonly string[]).includes(value);
}

/** URL compatibility: the former `film` preset is now the top `high` level. */
export function parseQuality(value: string | null): Quality | null {
  if (value === 'film') return 'high';
  return value !== null && isQuality(value) ? value : null;
}

export interface QualitySettings {
  /** render resolution divisor relative to CSS pixels (Babylon hardwareScalingLevel) */
  scaling: (devicePixelRatio: number) => number;
  shadows: boolean;
  anisotropy: number;
}

/**
 * Okhtyrka view distance per quality, m. This is the city's fog end: outdoor culling cuts at
 * 1.2× the fog end, so the value is sized against the exponential city haze (0.00017/m at
 * ground level) — beyond ~3.6 km the haze has swallowed most of a tile, and the far plane sits
 * well past that. Tile streaming caps its far radius to the same distance (stream-policy.ts).
 */
export const CITY_VIEW_DISTANCE_M: Record<Quality, number> = {
  low: 1600,
  medium: 2400,
  high: 4200,
};

/**
 * City far plane, m. Deliberately not tied to the view distance: the sky dome is a 9 km
 * sphere around the origin (classic-look.ts), so a far plane under ~14 km clips it into a
 * pale arc against the clear colour. 20 km also keeps the whole horizon skirt in range;
 * the culling cutoff far inside it is what saves the draw calls.
 */
export const CITY_MAX_Z_M = 20000;

/** Linear fog start for the city on `low` (city grade off), as a fraction of the view distance. */
export const CITY_LINEAR_FOG_START_FRACTION = 0.45;

/**
 * Quality used when the URL does not name one: phones (coarse pointer) start on `low` —
 * their GPUs are the weak link and DPR-3 panels triple the fragment cost — while fine-pointer
 * devices keep `medium`. An explicit ?quality= always wins; the settings screen can raise it.
 */
export function resolveDefaultQuality(explicit: Quality | null, coarsePointer: boolean): Quality {
  if (explicit !== null) return explicit;
  return coarsePointer ? 'low' : 'medium';
}

const HIGH_SETTINGS: QualitySettings = {
  scaling: dpr => 1 / Math.min(Math.max(dpr, 1), 2),
  shadows: true,
  anisotropy: 8,
};

export const QUALITY_SETTINGS: Record<Quality, QualitySettings> = {
  low: { scaling: () => 1.5, shadows: false, anisotropy: 1 },
  // Capped at 2x like high: uncapped medium rendered at native DPR (up to 3x on phones),
  // which made the "cheaper" level the most expensive one in pixels.
  medium: {
    scaling: dpr => 1 / Math.min(Math.max(dpr, 1), 2),
    shadows: false,
    anisotropy: 4,
  },
  high: HIGH_SETTINGS,
};

export const QUALITY_LABELS: Record<Quality, string> = {
  low: 'Низька',
  medium: 'Середня',
  high: 'Висока',
};
