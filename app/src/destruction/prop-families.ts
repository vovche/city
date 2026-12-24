// Which street furniture can be knocked over and how it takes a hit. Pure tables.
import type { HitMaterial } from './crash-effects';

export type PropKind =
  | 'concretePole'
  | 'woodPole'
  | 'lamp'
  | 'trafficLight'
  | 'sign'
  | 'bin'
  | 'bench'
  | 'shelter'
  | 'kiosk'
  | 'fence'
  | 'masonry';

export interface PropFeel {
  /** Slower contacts only stop the car, m/s. */
  breakMps: number;
  /** Speed the car loses when it goes through, m/s. */
  loseMps: number;
  hit: HitMaterial;
  /** How the thing goes: tips over whole, is thrown whole, or falls into pieces. */
  falls: 'tip' | 'fly' | 'apart';
}

export const PROP_FEEL: Record<PropKind, PropFeel> = {
  concretePole: { breakMps: 8, loseMps: 5, hit: 'stone', falls: 'tip' },
  woodPole: { breakMps: 6, loseMps: 3, hit: 'wood', falls: 'tip' },
  lamp: { breakMps: 5, loseMps: 2, hit: 'metal', falls: 'tip' },
  trafficLight: { breakMps: 4, loseMps: 2, hit: 'metal', falls: 'tip' },
  sign: { breakMps: 2, loseMps: 0.7, hit: 'metal', falls: 'fly' },
  bin: { breakMps: 1.2, loseMps: 0.5, hit: 'metal', falls: 'fly' },
  bench: { breakMps: 2, loseMps: 1, hit: 'wood', falls: 'fly' },
  shelter: { breakMps: 6, loseMps: 4, hit: 'glass', falls: 'apart' },
  kiosk: { breakMps: 6, loseMps: 5, hit: 'glass', falls: 'apart' },
  fence: { breakMps: 2.5, loseMps: 0.9, hit: 'wood', falls: 'apart' },
  masonry: { breakMps: 5, loseMps: 3, hit: 'stone', falls: 'apart' },
};

/**
 * What a material's triangles are: a thing that stands by itself, a part of what it touches, a
 * run of fence panels, a wire between poles.
 */
export type PropRole = 'stand' | 'part' | 'fence' | 'wire';

export interface PropFamily {
  role: PropRole;
  /** Without it the shape decides, see `kindByShape`. */
  kind?: PropKind;
}

const FAMILIES: readonly (readonly [RegExp, PropFamily])[] = [
  [/^wire$/, { role: 'wire' }],
  [/^pole_concrete/, { role: 'stand', kind: 'concretePole' }],
  [/^pole_wood/, { role: 'stand', kind: 'woodPole' }],
  [/^lamp_pole/, { role: 'stand', kind: 'lamp' }],
  [/^traffic_pole/, { role: 'stand', kind: 'trafficLight' }],
  [/^sign_pole/, { role: 'stand', kind: 'sign' }],
  [/^bus_/, { role: 'stand', kind: 'shelter' }],
  [/^(lamp_|traffic_|sign_face|street_face)/, { role: 'part' }],
  [/^(bench_|bin_|gate_|fence_metal)/, { role: 'stand' }],
  [/^fence_/, { role: 'fence' }],
];

/** Every tile asks for the same few hundred materials again. */
const familyOf = new Map<string, PropFamily | null>();

/** null: graves, awnings, shop signs and everything that is no street furniture stay whole. */
export function propFamily(material: string): PropFamily | null {
  let family = familyOf.get(material);
  if (family === undefined) {
    family = FAMILIES.find(([name]) => name.test(material))?.[1] ?? null;
    familyOf.set(material, family);
  }
  return family;
}

const BIN_HEIGHT_M = 1.35;
const BIN_LENGTH_M = 0.95;
const BENCH_LENGTH_M = 3;

/** Benches, bins and gates share their materials: only the shape tells them apart. */
export function kindByShape(length: number, height: number): PropKind {
  if (height > BIN_HEIGHT_M) return 'fence';
  if (length < BIN_LENGTH_M) return 'bin';
  return length < BENCH_LENGTH_M ? 'bench' : 'fence';
}

/** The fence atlas has nine strips, the first at the top (map/generator/stages/28_fences.py). */
const FENCE_STRIPS = 9;
const SHEET_STRIPS = [4, 5, 6];
const FIRST_MASONRY_STRIP = 7;

export interface PanelFeel {
  kind: 'fence' | 'masonry';
  hit: HitMaterial;
}

/** What a fence panel is made of, by its texture coordinate or, without one, its material. */
export function panelFeel(material: string, v: number | null): PanelFeel {
  if (v === null) {
    if (/plinth|brick|concrete/.test(material)) return { kind: 'masonry', hit: 'stone' };
    return { kind: 'fence', hit: /mesh|metal|sheet/.test(material) ? 'metal' : 'wood' };
  }
  const strip = Math.floor((1 - v) * FENCE_STRIPS);
  if (strip >= FIRST_MASONRY_STRIP) return { kind: 'masonry', hit: 'stone' };
  return { kind: 'fence', hit: SHEET_STRIPS.includes(strip) ? 'metal' : 'wood' };
}
