// The light of one hour of the day. All light is exposed: 1 is about what a white wall in the sun
// sends to the eye. Light on a surface is divided by pi, so light = albedo * these numbers. Pure.
import { DAY_NUMBERS, DUSK_NUMBERS, NIGHT_NUMBERS, type SkyNumbers } from './sky-numbers';

export type Rgb = readonly [number, number, number];

export interface SkyHour extends SkyNumbers {
  /** Light of the sun (or the moon) on a surface that faces it. */
  sun: Rgb;
  /** Light of the disc in the sky; 0 behind a cloud. */
  disc: number;
  /** 0 by day, 1 at night: windows, lamps, headlights. */
  night: number;
  /** Loss in clear air per metre, blue more and red less. */
  clearAir: number;
  /** Haze at the ground: how much light is left after `HAZE_AT_M`. */
  haze: number;
}

/**
 * Day: level ground gets 2.2 times as much light from the sun as from the sky (measured in the
 * panorama 2.4). With the tone curve that shows 18 % grey as 156 in the sun and 95 in open shade,
 * and a white wall in the sun as 240.
 */
export const SKY_DAY: SkyHour = {
  ...DAY_NUMBERS,
  sun: [2.38, 2.17, 1.77],
  disc: 6,
  night: 0,
  clearAir: 6e-5,
  haze: 0.1,
};
/** The sun is about to set: orange walls, long blue shades, the first windows are lit. */
export const SKY_DUSK: SkyHour = {
  ...DUSK_NUMBERS,
  sun: [2.1, 0.94, 0.28],
  disc: 0,
  night: 0.35,
  clearAir: 6e-5,
  haze: 0.1,
};
/** Moonlight, far brighter than the real one: a child must find the way. */
export const SKY_NIGHT: SkyHour = {
  ...NIGHT_NUMBERS,
  sun: [0.12, 0.155, 0.23],
  disc: 2.4,
  night: 1,
  clearAir: 6e-5,
  haze: 0.1,
};

export const SKY_HOURS = { day: SKY_DAY, dusk: SKY_DUSK, night: SKY_NIGHT };

/** Sharpness of the bright band over the horizon; the shaders spell this power out. */
export const HORIZON_POWER = 4;
/** Average colour of the ground seen from above, and the part of it that lies in the sun. */
const GROUND: Rgb = [0.17, 0.19, 0.12];
const GROUND_IN_SUN = 0.75;
/** Walls and slabs beside a place send warmer light than lawns, but stand in the shade more often. */
const STREET: Rgb = [0.3, 0.27, 0.23];
const STREET_IN_SUN = 0.35;

/** Colour of the sky in a direction; the shaders use the same formula (light-glsl.ts). */
export function skyAt({ zenith, horizon, halo, towards }: SkyHour, [x, y, z]: Rgb): Rgb {
  const band = (1 - Math.max(y, 0)) ** HORIZON_POWER;
  const near = Math.max(x * towards[0] + y * towards[1] + z * towards[2], 0);
  const glow = (0.35 * near ** 6 + 0.65 * near ** 48) * (0.35 + 0.65 * band);
  return [0, 1, 2].map(
    i => zenith[i]! * (1 - band) + horizon[i]! * band + halo[i]! * glow,
  ) as unknown as Rgb;
}

export interface GroundLight {
  /** Ambient light by direction of the surface, nine colours: sky above, lit ground below. */
  ambient: Rgb[];
  /** Light from the street around. */
  bounce: Rgb;
}

/** Sum of the nine parts for a surface with normal x, y, z; the same as `ambientLight` in GLSL. */
export function ambientAt(parts: readonly Rgb[], [x, y, z]: Rgb): Rgb {
  const basis = [1, y, z, x, x * y, y * z, 3 * z * z - 1, x * z, x * x - y * y];
  return [0, 1, 2].map(i =>
    Math.max(
      0,
      basis.reduce((sum, b, k) => sum + b * parts[k]![i]!, 0),
    ),
  ) as unknown as Rgb;
}

export function groundLight(hour: SkyHour): GroundLight {
  const fromSky = ambientAt(hour.ambient, [0, 1, 0]);
  const lit = (albedo: Rgb, share: number): Rgb =>
    albedo.map(
      (a, i) => a * (fromSky[i]! + share * hour.sun[i]! * Math.max(hour.towards[1], 0)),
    ) as unknown as Rgb;
  const ground = lit(GROUND, GROUND_IN_SUN);
  // An even lower half of the world gives (1 - normal.y) / 2 of its light.
  const ambient = hour.ambient.map(
    (part, k) =>
      part.map((v, i) => v + (k === 0 ? 0.5 : k === 1 ? -0.5 : 0) * ground[i]!) as unknown as Rgb,
  );
  return { ambient, bounce: lit(STREET, STREET_IN_SUN) };
}
