// Inks of the B4 «Бюджет» heat map per city view. Levels differ in hue AND luminance
// (near brightest, ok middle, over darkest) and over tiles are hatched too, so the map reads in
// greyscale and for red–green colour blindness. Pure: no DOM, no Babylon.
import type { CityViewMode } from '../render/city-view';
import type { BudgetLevel } from './tile-budget';

export const BUDGET_LEVELS: readonly BudgetLevel[] = ['ok', 'near', 'over'];

export interface BudgetPalette {
  level: Readonly<Record<BudgetLevel, string>>;
  /** fill alpha of a fully used level; lighter tiles fade towards FILL_FLOOR of it */
  fill: Readonly<Record<BudgetLevel, number>>;
  /** inner ring in the level colour */
  ringAlpha: number;
  /** dark outer edge of every tile: the crisp boundary between neighbours */
  edge: string;
  edgeAlpha: number;
  /** hatch over `over` tiles */
  hatch: string;
  hatchAlpha: number;
  /** ring around the aimed tile and its casing */
  hover: string;
  hoverCasing: string;
}

/** Dark and light text candidates for chips and swatches in the widget. */
export const TEXT_DARK = '#0b1d20';
export const TEXT_LIGHT = '#fffbe9';

const PALETTES: Readonly<Record<CityViewMode, BudgetPalette>> = {
  // Textured city underneath is busy: saturated inks, stronger fills.
  reality: {
    level: { ok: '#22c97d', near: '#ffd426', over: '#ff3d4a' },
    fill: { ok: 0.2, near: 0.32, over: 0.4 },
    ringAlpha: 0.92,
    edge: TEXT_DARK,
    edgeAlpha: 0.8,
    hatch: '#4a0010',
    hatchAlpha: 0.55,
    hover: TEXT_LIGHT,
    hoverCasing: TEXT_DARK,
  },
  urban: {
    level: { ok: '#3ccf8e', near: '#ffc53d', over: '#ef3e4f' },
    fill: { ok: 0.16, near: 0.28, over: 0.36 },
    ringAlpha: 0.88,
    edge: TEXT_DARK,
    edgeAlpha: 0.68,
    hatch: '#5a0716',
    hatchAlpha: 0.5,
    hover: TEXT_LIGHT,
    hoverCasing: TEXT_DARK,
  },
  // Light paper with navy ink: deeper tones, navy edge to match the guides.
  blueprint: {
    level: { ok: '#11a275', near: '#f2a900', over: '#d7263d' },
    fill: { ok: 0.14, near: 0.26, over: 0.32 },
    ringAlpha: 0.9,
    edge: '#0a2540',
    edgeAlpha: 0.75,
    hatch: '#5c0a1a',
    hatchAlpha: 0.5,
    hover: '#fff3b0',
    hoverCasing: '#0a2540',
  },
};

export function budgetPalette(mode: CityViewMode): BudgetPalette {
  return PALETTES[mode];
}

/** Share of the level's fill alpha left for an almost empty tile. */
export const FILL_FLOOR = 0.55;

/** Fill alpha of a tile: the level base, ramped by how much of the limit it uses. */
export function fillAlpha(palette: BudgetPalette, level: BudgetLevel, worst: number): number {
  const share = Math.min(1, Math.max(0, worst));
  return palette.fill[level] * (FILL_FLOOR + (1 - FILL_FLOOR) * share);
}

/** [r, g, b] in 0..1. */
export function hexRgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** WCAG 2 relative luminance. */
export function luminance(hex: string): number {
  const [r, g, b] = hexRgb(hex).map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** WCAG 2 contrast ratio, 1…21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

/** Text colour with the better contrast on `background`. */
export function readableText(background: string): string {
  return contrast(TEXT_DARK, background) >= contrast(TEXT_LIGHT, background)
    ? TEXT_DARK
    : TEXT_LIGHT;
}
