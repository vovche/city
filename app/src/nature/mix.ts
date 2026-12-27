// How loud each voice of the summer nature is for a listener. Pure.
import type { Shelter } from '../audio/listener';
import type { CityTime } from '../render/okh-art/city-time';
import type { Weather } from '../weather/state';

export const NATURE_LAYERS = ['stream', 'frogs', 'rustle', 'crickets', 'nightingales'] as const;
export type NatureLayer = (typeof NATURE_LAYERS)[number];

/** June to August: the rest of the year the woods and the water are silent. */
export const SUMMER_MONTHS: readonly number[] = [6, 7, 8];
/** Water is at full voice up to here and silent from `WATER_REACH_M`, m. */
export const WATER_FULL_M = 6;
export const WATER_REACH_M = 40;
/** The murmur of the river itself does not carry as far as the frogs, m. */
export const STREAM_REACH_M = 28;
/** Trees in the square round the listener (sense.ts): a wood begins here and is complete there. */
export const FOREST_FROM_TREES = 20;
export const FOREST_FULL_TREES = 45;
/** At the bank the frogs are in front of the birds and insects. */
const BANK_CRICKETS = 0.4;
const BANK_NIGHTINGALES = 0.22;
/** Nothing is heard from this high above the ground, m. */
export const SILENT_ABOVE_M = 60;

const SHELTERS: Readonly<Record<Shelter, { gain: number; lowpassHz: number }>> = {
  open: { gain: 1, lowpassHz: 16000 },
  car: { gain: 0.35, lowpassHz: 1400 },
  indoor: { gain: 0.2, lowpassHz: 800 },
  helicopter: { gain: 0.08, lowpassHz: 1200 },
};

type Levels = Record<NatureLayer, number>;

/** Frogs like the rain; insects and birds mostly fall silent. */
const WEATHER: Readonly<Record<Weather, Levels>> = {
  clear: { stream: 1, frogs: 1, rustle: 1, crickets: 1, nightingales: 1 },
  rain: { stream: 0.7, frogs: 0.7, rustle: 0.5, crickets: 0.1, nightingales: 0.15 },
  fog: { stream: 0.9, frogs: 0.8, rustle: 0.5, crickets: 0.7, nightingales: 0.6 },
};

export interface NatureScene {
  /** 1..12 */
  month: number;
  time: CityTime;
  /** The first minutes of a day. */
  morning: boolean;
  weather: Weather;
  /** Distance to the nearest water, m; null when none is in reach. */
  waterM: number | null;
  /** Trees round the listener. */
  trees: number;
  /** Height of the listener above the ground, m. */
  heightM: number;
  shelter: Shelter;
}

export interface NatureMix {
  /** 0..1 per layer. */
  levels: Levels;
  lowpassHz: number;
}

const clamp = (v: number): number => Math.min(1, Math.max(0, v));

/** 1 next to the water, 0 from `reach` on. */
export const waterShare = (distanceM: number | null, reachM = WATER_REACH_M): number =>
  distanceM === null ? 0 : clamp((reachM - distanceM) / (reachM - WATER_FULL_M));

export const forestShare = (trees: number): number =>
  clamp((trees - FOREST_FROM_TREES) / (FOREST_FULL_TREES - FOREST_FROM_TREES));

export function natureMix(scene: NatureScene): NatureMix {
  const shelter = SHELTERS[scene.shelter];
  const summer = SUMMER_MONTHS.includes(scene.month);
  const common = summer ? shelter.gain * clamp(1 - scene.heightM / SILENT_ABOVE_M) : 0;
  const water = waterShare(scene.waterM);
  const forest = forestShare(scene.trees);
  const background = (bank: number) => forest * (1 - water) + bank * water;
  const night = scene.time === 'night' ? 1 : scene.time === 'dusk' ? 0.6 : 0;
  const morning = scene.time === 'day' && scene.morning ? 1 : 0;
  const weather = WEATHER[scene.weather];
  const level = (layer: NatureLayer, share: number): number => common * share * weather[layer];
  return {
    levels: {
      stream: level('stream', waterShare(scene.waterM, STREAM_REACH_M)),
      // Frogs are louder after sunset.
      frogs: level('frogs', water * (night ? 1 : 0.8)),
      rustle: level('rustle', forest),
      crickets: level('crickets', background(BANK_CRICKETS) * night),
      nightingales: level('nightingales', background(BANK_NIGHTINGALES) * morning),
    },
    lowpassHz: shelter.lowpassHz,
  };
}
