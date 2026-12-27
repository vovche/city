// The player's saved choices that have no older storage key of their own. Read by the start
// screen and by the game, so nothing here may import the engine.
import type { TimeChoice } from '../app/day-clock';
import { parseQuality, type Quality } from '../render/quality-levels';
import type { PhysicsChoice } from '../drive/realistic';
import type { StorageLike } from '../audio/settings';
import { parseSeason, type SeasonChoice } from '../season/state';
import { parseWeather, type WeatherChoice } from '../weather/state';

export const PREFERENCES_KEY = 'bell.preferences';
export const TIME_CHOICES: readonly TimeChoice[] = ['day', 'dusk', 'night', 'auto'];
export const CAMERA_MODES = ['first', 'third', 'orbit'] as const;
export type CameraChoice = (typeof CAMERA_MODES)[number];
export const MOUSE_SPEED = { min: 0.4, max: 2.5, step: 0.1, default: 1 } as const;

export interface Preferences {
  /** null: chosen by the device. */
  quality: Quality | null;
  time: TimeChoice;
  weather: WeatherChoice;
  /** Summer, winter or by the calendar: the town, its weather and the night sky. */
  season: SeasonChoice;
  camera: CameraChoice;
  /** The car radio works at all. */
  radio: boolean;
  /** Show the station name when the radio starts to sound. */
  stationName: boolean;
  minimap: boolean;
  /** Multiplier of the mouse look. */
  mouseSpeed: number;
  invertY: boolean;
  /** Arcade stunts earn nitro. */
  stunts: boolean;
  /** Police patrol the city and keep a wanted level. */
  police: boolean;
  /** Fictional recruitment encounters are opt-in, including on old saves. */
  tck: boolean;
  /** The player gets hungry and may starve. */
  hunger: boolean;
  /** How the car drives: by the figures of its model, or the arcade way. */
  physics: PhysicsChoice;
  /** Anonymous statistics may be sent (stats/). */
  stats: boolean;
}

export const DEFAULT_PREFERENCES: Readonly<Preferences> = {
  quality: null,
  time: 'day',
  weather: 'clear',
  season: 'auto',
  camera: 'first',
  radio: true,
  stationName: true,
  minimap: true,
  mouseSpeed: MOUSE_SPEED.default,
  invertY: false,
  stunts: false,
  police: true,
  tck: false,
  hunger: true,
  physics: 'real',
  stats: true,
};

const oneOf = <T>(values: readonly T[], value: unknown, fallback: T): T =>
  values.includes(value as T) ? (value as T) : fallback;
const flag = (value: unknown, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback;

/** Saved choices; anything missing or broken is the default. */
export function loadPreferences(storage: StorageLike | null): Preferences {
  let saved: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(storage?.getItem(PREFERENCES_KEY) ?? '{}') as unknown;
    if (parsed && typeof parsed === 'object') saved = parsed as Record<string, unknown>;
  } catch {
    // Private mode or broken JSON: the defaults.
  }
  const d = DEFAULT_PREFERENCES;
  const speed = Number(saved.mouseSpeed ?? d.mouseSpeed);
  return {
    quality: parseQuality(typeof saved.quality === 'string' ? saved.quality : null),
    time: oneOf(TIME_CHOICES, saved.time, d.time),
    weather: parseWeather(saved.weather) ?? d.weather,
    season: parseSeason(saved.season) ?? d.season,
    camera: oneOf(CAMERA_MODES, saved.camera, d.camera),
    radio: flag(saved.radio, d.radio),
    stationName: flag(saved.stationName, d.stationName),
    minimap: flag(saved.minimap, d.minimap),
    mouseSpeed: Number.isFinite(speed)
      ? Math.min(MOUSE_SPEED.max, Math.max(MOUSE_SPEED.min, speed))
      : d.mouseSpeed,
    invertY: flag(saved.invertY, d.invertY),
    stunts: flag(saved.stunts, d.stunts),
    police: flag(saved.police, d.police),
    tck: flag(saved.tck, d.tck),
    hunger: flag(saved.hunger, d.hunger),
    physics: oneOf(['real', 'arcade'] as const, saved.physics, d.physics),
    stats: flag(saved.stats, d.stats),
  };
}

export function savePreferences(storage: StorageLike | null, next: Preferences): void {
  try {
    storage?.setItem(PREFERENCES_KEY, JSON.stringify(next));
  } catch {
    // Not remembered.
  }
}
