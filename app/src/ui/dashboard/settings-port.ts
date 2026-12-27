// What the dashboard can change, one get/set pair per setting. The start screen uses the stored
// values as they are; the game wraps them so a change is also applied at once.
import type { TimeChoice } from '../../app/day-clock';
import type { Quality } from '../../render/quality-levels';
import type { PhysicsChoice } from '../../drive/realistic';
import type { WeatherChoice } from '../../weather/state';
import type { SeasonChoice } from '../../season/state';
import { loadRadio, saveRadio } from '../../audio/radio-store';
import { loadSettings, saveSettings } from '../../audio/settings';
import { loadDiagSettings, saveDiagSettings, type DiagKey } from '../diag-settings';
import {
  isMobileOrCoarse,
  readMinimalPreference,
  resolveMinimalSetting,
  writeMinimalPreference,
} from '../minimal-setting';
import {
  loadPreferences,
  savePreferences,
  type CameraChoice,
  type Preferences,
} from '../preferences';

export const TOUCH_KEY = 'bell-touch';
export type TouchChoice = 'auto' | 'on' | 'off';

export interface Binding<T> {
  get(): T;
  set(value: T): void;
}

export interface SettingsPort {
  /** null: by the device. */
  quality: Binding<Quality | null>;
  time: Binding<TimeChoice>;
  weather: Binding<WeatherChoice>;
  season: Binding<SeasonChoice>;
  camera: Binding<CameraChoice>;
  minimal: Binding<boolean>;
  minimap: Binding<boolean>;
  speed: Binding<boolean>;
  fps: Binding<boolean>;
  sound: Binding<boolean>;
  volume: Binding<number>;
  radio: Binding<boolean>;
  radioVolume: Binding<number>;
  stationName: Binding<boolean>;
  touch: Binding<TouchChoice>;
  mouseSpeed: Binding<number>;
  invertY: Binding<boolean>;
  stunts: Binding<boolean>;
  police: Binding<boolean>;
  tck: Binding<boolean>;
  hunger: Binding<boolean>;
  physics: Binding<PhysicsChoice>;
  stats: Binding<boolean>;
}

export function readTouchChoice(storage: Storage | null): TouchChoice | null {
  try {
    const saved = storage?.getItem(TOUCH_KEY);
    return saved === 'on' || saved === 'off' || saved === 'auto' ? saved : null;
  } catch {
    return null;
  }
}

export function createStoredSettings(storage: Storage | null): SettingsPort {
  const preference = <K extends keyof Preferences>(key: K): Binding<Preferences[K]> => ({
    get: () => loadPreferences(storage)[key],
    set: value => savePreferences(storage, { ...loadPreferences(storage), [key]: value }),
  });
  const diag = (key: DiagKey): Binding<boolean> => ({
    get: () => loadDiagSettings(storage)[key],
    set: value => saveDiagSettings(storage, { ...loadDiagSettings(storage), [key]: value }),
  });
  return {
    quality: preference('quality'),
    time: preference('time'),
    weather: preference('weather'),
    season: preference('season'),
    camera: preference('camera'),
    minimal: {
      get: () => resolveMinimalSetting(null, readMinimalPreference(storage), isMobileOrCoarse()),
      set: value => writeMinimalPreference(value, storage),
    },
    minimap: preference('minimap'),
    speed: diag('speed'),
    fps: diag('fps'),
    sound: {
      get: () => !loadSettings(storage, '').muted,
      set: on => saveSettings(storage, { ...loadSettings(storage, ''), muted: !on }),
    },
    volume: {
      get: () => loadSettings(storage, '').volume,
      set: volume => saveSettings(storage, { ...loadSettings(storage, ''), volume }),
    },
    radio: preference('radio'),
    radioVolume: {
      get: () => loadRadio(storage).volume,
      set: volume => saveRadio(storage, { ...loadRadio(storage), volume }),
    },
    stationName: preference('stationName'),
    touch: {
      get: () => readTouchChoice(storage) ?? 'auto',
      set: choice => {
        try {
          storage?.setItem(TOUCH_KEY, choice);
        } catch {
          // Not remembered.
        }
      },
    },
    mouseSpeed: preference('mouseSpeed'),
    invertY: preference('invertY'),
    stunts: preference('stunts'),
    police: preference('police'),
    tck: preference('tck'),
    hunger: preference('hunger'),
    physics: preference('physics'),
    stats: preference('stats'),
  };
}
