// What rain and fog do to the light and the air of the town. Pure.
import type { Weather } from '../../weather/state';
import type { Rgb, SkyHour } from './sky-model';

export interface WeatherAir {
  hour: SkyHour;
  /** 0 the sky of the photograph … 1 covered. */
  overcast: number;
  /** Fog or rain in the air on top of the haze, per metre (q of air.ts). */
  murk: number;
}

interface Look {
  sun: number;
  sky: number;
  ambient: number;
  murk: number;
}

/** About a third of the light of things is left at 200 m in rain, at 50 m in fog. */
const LOOKS: Readonly<Record<Exclude<Weather, 'clear'>, Look>> = {
  rain: { sun: 0.15, sky: 0.45, ambient: 0.8, murk: 0.006 },
  fog: { sun: 0.2, sky: 0.7, ambient: 0.9, murk: 0.025 },
};

const luma = ([r, g, b]: Rgb): number => 0.21 * r + 0.72 * g + 0.07 * b;
const scale = (c: Rgb, by: number): Rgb => [c[0] * by, c[1] * by, c[2] * by];
/** Towards grey of the same brightness. */
const greyed = (c: Rgb, share: number): Rgb => {
  const g = luma(c);
  return [c[0] + (g - c[0]) * share, c[1] + (g - c[1]) * share, c[2] + (g - c[2]) * share];
};

export function weatherAir(hour: SkyHour, weather: Weather): WeatherAir {
  if (weather === 'clear') return { hour, overcast: 0, murk: 0 };
  const look = LOOKS[weather];
  const cloud = luma(hour.horizon) * look.sky;
  return {
    overcast: 1,
    murk: look.murk,
    hour: {
      ...hour,
      sun: scale(greyed(hour.sun, 0.7), look.sun),
      disc: 0,
      zenith: [cloud * 0.9, cloud * 0.94, cloud],
      horizon: [cloud * 0.98, cloud, cloud * 1.03],
      halo: scale(hour.halo, 0.02),
      ambient: hour.ambient.map(part => scale(greyed(part, 0.8), look.ambient)),
    },
  };
}
