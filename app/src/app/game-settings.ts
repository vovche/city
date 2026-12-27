// The stored settings with their effect on the running game.
import { mouseLook } from '../input/mouse-look';
import { weatherNow } from '../weather/state';
import { applySeason, seasonNow } from '../season/state';
import type { Quality } from '../render/quality-levels';
import {
  createStoredSettings,
  type Binding,
  type SettingsPort,
  type TouchChoice,
} from '../ui/dashboard/settings-port';
import type { DiagKey, DiagSettings } from '../ui/diag-settings';
import { loadPreferences, type CameraChoice } from '../ui/preferences';
import type { CarRadio } from './car-radio';
import type { Session } from './session';

export interface GameSettingsDeps {
  storage: Storage | null;
  coarsePointer: boolean;
  getDiag(): DiagSettings;
  setDiag(key: DiagKey, value: boolean): void;
  getTouch(): TouchChoice;
  setTouch(choice: TouchChoice): void;
  setCamera(mode: CameraChoice): void;
  carRadio: CarRadio;
}

/** Once the player changes a preference, the original link must not override
 * their new choice on the next graphics restart. Keep unrelated options. */
export function dropLaunchOption(
  name: 'time' | 'quality' | 'camera' | 'minimal' | 'touch' | 'weather' | 'season',
): void {
  const url = new URL(location.href);
  if (!url.searchParams.has(name)) return;
  url.searchParams.delete(name);
  history.replaceState(history.state, '', url);
}

export function createGameSettings(s: Session, deps: GameSettingsDeps): SettingsPort {
  const stored = createStoredSettings(deps.storage);
  const live = <T>(binding: Binding<T>, apply: (value: T) => void): Binding<T> => ({
    get: binding.get,
    set(value) {
      binding.set(value);
      apply(value);
    },
  });
  const diag = (key: DiagKey): Binding<boolean> => ({
    get: () => deps.getDiag()[key],
    set: value => deps.setDiag(key, value),
  });
  const applyDisplay = (): void => {
    const { minimap, mouseSpeed, invertY, stunts, police, tck, hunger, physics } = loadPreferences(
      deps.storage,
    );
    s.stuntsOn = stunts;
    s.policeOn = police;
    s.tckOn = tck && police;
    if (!s.tckOn) s.cancelInspection?.();
    s.hungerOn = hunger;
    s.physics = physics;
    document.body.classList.toggle('bell--no-minimap', !minimap);
    mouseLook.speed = mouseSpeed;
    mouseLook.invertY = invertY;
  };
  applyDisplay();
  const season = (): void => applySeason(s.params.date, navigator.webdriver);
  seasonNow.choice = s.params.season;
  season();
  /** `?quality=` holds until the player picks another level. */
  let quality: Quality | null = s.params.quality;

  return {
    quality: {
      get: () => quality,
      set(value) {
        quality = value;
        stored.quality.set(value);
        dropLaunchOption('quality');
        s.quality.set(value ?? s.autoQuality);
      },
    },
    time: {
      get: () => s.timeChoice,
      set(value) {
        stored.time.set(value);
        s.timeChoice = value;
        dropLaunchOption('time');
      },
    },
    weather: {
      get: () => weatherNow.choice,
      set(value) {
        stored.weather.set(value);
        dropLaunchOption('weather');
        weatherNow.choice = value;
      },
    },
    season: {
      get: () => seasonNow.choice,
      set(value) {
        stored.season.set(value);
        dropLaunchOption('season');
        seasonNow.choice = value;
        season();
      },
    },
    camera: {
      get: () => s.playerCamera.mode,
      set(mode) {
        stored.camera.set(mode);
        dropLaunchOption('camera');
        deps.setCamera(mode);
      },
    },
    minimal: { get: () => s.hud.minimal, set: value => s.hud.toggleMinimal(value) },
    minimap: live(stored.minimap, applyDisplay),
    speed: diag('speed'),
    fps: diag('fps'),
    sound: { get: () => !s.audio.muted, set: on => s.audio.setMuted(!on) },
    volume: { get: () => s.audio.volume, set: value => s.audio.setVolume(value) },
    radio: live(stored.radio, deps.carRadio.applyPreferences),
    radioVolume: { get: () => deps.carRadio.volume, set: deps.carRadio.setVolume },
    stationName: stored.stationName,
    touch: {
      get: deps.getTouch,
      set(value) {
        stored.touch.set(value);
        dropLaunchOption('touch');
        deps.setTouch(value);
      },
    },
    mouseSpeed: live(stored.mouseSpeed, applyDisplay),
    invertY: live(stored.invertY, applyDisplay),
    stunts: live(stored.stunts, applyDisplay),
    police: live(stored.police, applyDisplay),
    tck: live(stored.tck, applyDisplay),
    hunger: live(stored.hunger, applyDisplay),
    physics: live(stored.physics, applyDisplay),
    stats: live(stored.stats, on => s.stats?.setOn(on)),
  };
}
