// The light of one hour as one set of numbers, and the way from one to another. Pure.
import type { CityTime } from '../okh-art/city-time';
import { SKY_HOURS, type Rgb, type SkyHour } from './sky-model';

export interface HourLook extends SkyHour {
  /** Light of street lamps and of other cars' headlights, 0 off … 1. */
  lamp: number;
  /** Light of the player's headlights. */
  beam: number;
  /** Light of the town in the air just over the roofs, added to the horizon. */
  townHaze: Rgb;
}

export const HOUR_LOOKS: Readonly<Record<CityTime, HourLook>> = {
  day: { ...SKY_HOURS.day, lamp: 0, beam: 0, townHaze: [0, 0, 0] },
  dusk: { ...SKY_HOURS.dusk, lamp: 0.6, beam: 0.65, townHaze: [0.02, 0.012, 0.004] },
  night: { ...SKY_HOURS.night, lamp: 1, beam: 1, townHaze: [0.036, 0.021, 0.007] },
};

export const smooth = (t: number): number => {
  const x = Math.min(Math.max(t, 0), 1);
  return x * x * (3 - 2 * x);
};

const num = (a: number, b: number, t: number): number => a + (b - a) * t;
const rgb = (a: Rgb, b: Rgb, t: number): Rgb => [
  num(a[0], b[0], t),
  num(a[1], b[1], t),
  num(a[2], b[2], t),
];

/** Strength of what belongs to one sun (its light, the photographed sky): gone halfway. */
export const sunShare = (t: number): number => Math.abs(1 - 2 * smooth(t));

/** Whether the sun of `to` has taken over. */
export const sunSwapped = (t: number): boolean => smooth(t) >= 0.5;

/**
 * The look at share `t` of the way. Shadows cannot turn gradually (they are baked for one sun), so
 * the direct light goes out to the middle and comes back from the new side.
 */
export function mixLook(from: HourLook, to: HourLook, t: number): HourLook {
  if (t <= 0) return from;
  if (t >= 1) return to;
  const e = smooth(t);
  const same = from.towards.every((v, i) => v === to.towards[i]);
  const dim = same ? 1 : sunShare(t);
  return {
    towards: sunSwapped(t) ? to.towards : from.towards,
    sun: rgb(from.sun, to.sun, e).map(v => v * dim) as unknown as Rgb,
    disc: num(from.disc, to.disc, e),
    night: num(from.night, to.night, e),
    clearAir: num(from.clearAir, to.clearAir, e),
    haze: num(from.haze, to.haze, e),
    zenith: rgb(from.zenith, to.zenith, e),
    horizon: rgb(from.horizon, to.horizon, e),
    halo: rgb(from.halo, to.halo, e),
    ambient: from.ambient.map((part, k) => rgb(part, to.ambient[k]!, e)),
    lamp: num(from.lamp, to.lamp, e),
    beam: num(from.beam, to.beam, e),
    townHaze: rgb(from.townHaze, to.townHaze, e),
  };
}
