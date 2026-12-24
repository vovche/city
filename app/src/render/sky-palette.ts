// Colours of the city sky by hour, and the tone curve that turns lit colours into display ones.
export type Rgb = readonly [number, number, number];

/** Intensity of the sun light on a graded city day; shaders scale their sun effects by it. */
export const CITY_FULL_SUN = 1.1;

/**
 * Sky / haze palette: working-space fog input plus display colours (sRGB 0..1). `sunHaze` is added
 * to the horizon on the sun's side, `sunGlow` around the sun; `sunDisc` is how visible the disc is.
 */
export const CITY_SKY = {
  day: {
    hazeInput: [0.53, 0.6, 0.675] as Rgb,
    zenith: [0.17, 0.42, 0.82] as Rgb,
    cloudLight: [1, 0.985, 0.95] as Rgb,
    cloudShadow: [0.62, 0.7, 0.81] as Rgb,
    coverage: 0.8,
    sunHaze: [0.17, 0.1, -0.02] as Rgb,
    sunGlow: [1, 0.9, 0.66] as Rgb,
    sunDisc: 1,
  },
  night: {
    hazeInput: [0.13, 0.16, 0.25] as Rgb,
    zenith: [0.03, 0.05, 0.14] as Rgb,
    cloudLight: [0.25, 0.28, 0.4] as Rgb,
    cloudShadow: [0.07, 0.085, 0.16] as Rgb,
    coverage: 0.6,
    sunHaze: [0.03, 0.04, 0.07] as Rgb,
    sunGlow: [0.5, 0.6, 0.9] as Rgb,
    sunDisc: 1,
  },
  /** Working-space water colours for the graded look (chosen so ACES lands on natural tones). */
  waterGraded: {
    dayZenith: [0.276, 0.435, 0.679] as Rgb,
    dayDeepGreen: [0.292, 0.34, 0.253] as Rgb,
    dayDeepBlue: [0.237, 0.308, 0.356] as Rgb,
    nightZenith: [0.09, 0.12, 0.24] as Rgb,
    nightDeepGreen: [0.08, 0.105, 0.12] as Rgb,
    nightDeepBlue: [0.07, 0.1, 0.16] as Rgb,
  },
  /** Display-space water colours for `low` (no tone mapping). */
  waterDisplay: {
    dayZenith: [0.3, 0.52, 0.84] as Rgb,
    dayDeepGreen: [0.24, 0.29, 0.22] as Rgb,
    dayDeepBlue: [0.21, 0.27, 0.31] as Rgb,
    nightZenith: [0.012, 0.02, 0.06] as Rgb,
    nightDeepGreen: [0.025, 0.032, 0.028] as Rgb,
    nightDeepBlue: [0.024, 0.032, 0.042] as Rgb,
  },
} as const;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const toLinear = (c: number): number => Math.pow(clamp01(c), 2.2);
const toGamma = (c: number): number => Math.pow(clamp01(c), 1 / 2.2);

/** Babylon's ACESFilmicToneMapping matrices, row-major (same as imageProcessingFunctions). */
function acesFitted(v: [number, number, number]): [number, number, number] {
  const r = 0.59719 * v[0] + 0.35458 * v[1] + 0.04823 * v[2];
  const g = 0.076 * v[0] + 0.90834 * v[1] + 0.01566 * v[2];
  const b = 0.0284 * v[0] + 0.13383 * v[1] + 0.83777 * v[2];
  const fit = (x: number): number =>
    (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081);
  const f = [fit(r), fit(g), fit(b)] as const;
  return [
    clamp01(1.60475 * f[0] - 0.53108 * f[1] - 0.07367 * f[2]),
    clamp01(-0.10208 * f[0] + 1.10813 * f[1] - 0.00605 * f[2]),
    clamp01(-0.00327 * f[0] - 0.07276 * f[1] + 1.07602 * f[2]),
  ];
}

/**
 * Display colour of a working-space value after the city grade (linearise, exposure, ACES,
 * gamma, contrast), exactly as StandardMaterial's image processing writes it.
 */
export function toneMapDisplay(rgb: Rgb, exposure: number, contrast: number): Rgb {
  const tm = acesFitted([
    toLinear(rgb[0]) * exposure,
    toLinear(rgb[1]) * exposure,
    toLinear(rgb[2]) * exposure,
  ]);
  const out = tm.map(value => {
    const v = toGamma(value);
    const high = v * v * (3 - 2 * v);
    return clamp01(
      contrast < 1 ? 0.5 + (v - 0.5) * contrast : v * (2 - contrast) + high * (contrast - 1),
    );
  });
  return [out[0]!, out[1]!, out[2]!];
}
