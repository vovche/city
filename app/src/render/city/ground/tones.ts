// Colours of the ground: average linear reflectance of each surface, measured numbers and not taste.
// Rules, shader and whatever else grows out of the ground read the same ones.
import type { LookSources } from '../look-table';

type Tone = readonly [number, number, number];

export const GROUND_TONE = {
  /** Worn asphalt: warm grey, the binder is gone and the stones show. */
  asphaltMain: [0.158, 0.149, 0.135],
  asphaltOld: [0.182, 0.169, 0.149],
  paint: [0.52, 0.51, 0.48],
  slabs: [0.255, 0.243, 0.216],
  /** Cobbled streets and the reddish pavers beside them, in old quarters. */
  sett: [0.2, 0.192, 0.172],
  pavers: [0.3, 0.205, 0.17],
  concrete: [0.3, 0.29, 0.26],
  kerb: [0.36, 0.345, 0.31],
  lawn: [0.057, 0.088, 0.022],
  meadow: [0.082, 0.098, 0.032],
  /** Straw: what a dry lawn turns to. */
  dry: [0.24, 0.2, 0.09],
  earth: [0.2, 0.162, 0.115],
  track: [0.2, 0.17, 0.13],
  gravel: [0.175, 0.158, 0.135],
  /** Ploughed or stubble. */
  field: [0.15, 0.12, 0.08],
  forest: [0.1, 0.078, 0.047],
  sand: [0.36, 0.3, 0.21],
  bank: [0.085, 0.07, 0.05],
} as const satisfies Record<string, Tone>;

/** Surfaces a pixel may change to where two of them meet, in the order of `uOther`. */
export const OTHER = { lawn: 0, earth: 1 } as const;
const OTHERS = [
  ['grass_lawn', GROUND_TONE.lawn],
  ['dirt_path', GROUND_TONE.earth],
] as const;

/** Tint and layer per surface of `OTHER`, as the shader reads them. */
export function otherSurfaces(surface: LookSources['surface']): Float32Array {
  return Float32Array.from(
    OTHERS.flatMap(([name, tone]) => {
      const { mean, layer } = surface(name);
      return [...tone.map((value, i) => value / mean[i]!), layer];
    }),
  );
}

const number = (value: number): string => value.toFixed(4);
export const glslTone = (tone: Tone): string => `vec3(${tone.map(number).join(', ')})`;
/** What a tint of `from` is multiplied by to look like `to`. */
export const glslRatio = (to: Tone, from: Tone): string =>
  `vec3(${to.map((value, i) => number(value / from[i]!)).join(', ')})`;
