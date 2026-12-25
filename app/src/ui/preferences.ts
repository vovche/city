// The player's saved choices that have no older storage key of their own. Read by the start
// screen and by the game, so nothing here may import the engine.
import type { CityTime } from '../render/okh-art/city-time';
import { parseQuality, type Quality } from '../render/quality-levels';
import type { StorageLike } from '../audio/settings';

export const PREFERENCES_KEY = 'bell.preferences';
export const CITY_TIMES: readonly CityTime[] = ['day', 'dusk', 'night'];
export const CAMERA_MODES = ['first', 'third', 'orbit'] as const;
export type CameraChoice = (typeof CAMERA_MODES)[number];
export const MOUSE_SPEED = { min: 0.4, max: 2.5, step: 0.1, default: 1 } as const;

export interface Preferences {
  /** null: chosen by the device. */
  quality: Quality | null;
  time: CityTime;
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
}

export const DEFAULT_PREFERENCES: Readonly<Preferences> = {
  quality: null,
  time: 'day',
  camera: 'first',
  radio: true,
  stationName: true,
  minimap: true,
  mouseSpeed: MOUSE_SPEED.default,
  invertY: false,
  stunts: false,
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
    time: oneOf(CITY_TIMES, saved.time, d.time),
    camera: oneOf(CAMERA_MODES, saved.camera, d.camera),
    radio: flag(saved.radio, d.radio),
    stationName: flag(saved.stationName, d.stationName),
    minimap: flag(saved.minimap, d.minimap),
    mouseSpeed: Number.isFinite(speed)
      ? Math.min(MOUSE_SPEED.max, Math.max(MOUSE_SPEED.min, speed))
      : d.mouseSpeed,
    invertY: flag(saved.invertY, d.invertY),
    stunts: flag(saved.stunts, d.stunts),
  };
}

export function savePreferences(storage: StorageLike | null, next: Preferences): void {
  try {
    storage?.setItem(PREFERENCES_KEY, JSON.stringify(next));
  } catch {
    // Not remembered.
  }
}
