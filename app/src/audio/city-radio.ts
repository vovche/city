// Car radio controller for the Okhtyrka city simulator.
// Uses plain <audio> without crossOrigin so public Icecast/MP3/AAC streams without CORS headers
// still play cleanly in browsers; authentic FM tuning static comes from the shared Web Audio mixer.
import type { AudioEngine } from './engine';
import {
  CITY_RADIO_STATIONS,
  parseCustomRadioUrl,
  youtubePage,
  type RadioStation,
} from './radio-stations';
import { clampRadioVolume, loadRadio, saveRadio, type RadioChoice } from './radio-store';
import type { StorageLike } from './settings';
import { noiseBurst } from './synth';

export { CITY_RADIO_STORAGE_KEY } from './radio-store';
export const CUSTOM_STATION_ID = 'custom';
export const RADIO_CONNECT_TIMEOUT_MS = 9000;
/** The city starts on Radio ROKS, switched on, unless the player turned the radio off. */
export const DEFAULT_STATION_ID = 'radio-roks';

export type RadioStatus = 'off' | 'muted' | 'loading' | 'playing' | 'error';

export interface RadioState {
  /** The player's on/off choice; `power` is false while it waits (on foot, blocked autoplay). */
  on: boolean;
  power: boolean;
  status: RadioStatus;
  stationId: string;
  stationName: string;
  frequency: string;
  genre: string;
  streamUrl: string;
  customUrl: string;
  volume: number;
  error: string | null;
}

export interface RadioAudioElement {
  src: string;
  preload: string;
  loop: boolean;
  readonly duration: number;
  currentTime: number;
  volume: number;
  muted: boolean;
  play(): Promise<void> | void;
  pause(): void;
  load(): void;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
  removeAttribute?(name: string): void;
}

export interface CityRadio {
  getState(): RadioState;
  onChange(listener: (state: RadioState) => void): () => void;
  turnOn(): void;
  turnOff(): void;
  /** Switch on unless the player turned the radio off; a blocked autoplay waits for a gesture. */
  autoStart(): void;
  togglePower(): void;
  /** Sits down in a car: its remembered station (null: the default one) starts unless it was off. */
  tuneIn(choice: RadioChoice | null): void;
  /** Leaves the car: silence, without changing what the player chose. */
  suspend(): void;
  selectStation(id: string, autoPlay?: boolean): void;
  nextStation(): void;
  prevStation(): void;
  playCustomUrl(rawUrl: string): boolean;
  setVolume(volume: number): void;
  dispose(): void;
}

export interface CityRadioDeps {
  stations?: readonly RadioStation[];
  masterAudio?: Pick<AudioEngine, 'muted' | 'volume' | 'onChange' | 'play'> & {
    readonly worldMuted?: boolean;
  };
  storage?: StorageLike | null;
  createAudio?: () => RadioAudioElement | null;
  connectTimeoutMs?: number;
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function defaultCreateAudio(): RadioAudioElement | null {
  if (typeof document === 'undefined') return null;
  const el = document.createElement('audio');
  el.preload = 'none';
  return el;
}

export function createCityRadio(deps: CityRadioDeps = {}): CityRadio {
  const stations = deps.stations && deps.stations.length > 0 ? deps.stations : CITY_RADIO_STATIONS;
  const master = deps.masterAudio;
  const storage = deps.storage !== undefined ? deps.storage : defaultStorage();
  const createAudio = deps.createAudio ?? defaultCreateAudio;
  const connectTimeoutMs = deps.connectTimeoutMs ?? RADIO_CONNECT_TIMEOUT_MS;

  const saved = loadRadio(storage);
  /** The player's on/off choice; the radio is on by default. */
  let wantsPower = saved.power;
  /** An autoplay attempt the browser blocked: retried quietly on the next gesture. */
  let autoAttempt = false;
  let { customUrl, volume } = saved;

  const known = (id: string | undefined): id is string =>
    id === CUSTOM_STATION_ID ? customUrl !== '' : stations.some(s => s.id === id);
  const defaultStation = known(DEFAULT_STATION_ID) ? DEFAULT_STATION_ID : stations[0]!.id;
  let stationId = known(saved.stationId) ? saved.stationId : defaultStation;

  let power = false;
  let status: RadioStatus = 'off';
  let error: string | null = null;
  let tryingFallback = false;
  let activeUrl = '';
  let generation = 0;
  let disposed = false;
  let audio: RadioAudioElement | null = null;
  let stallTimer: ReturnType<typeof setTimeout> | null = null;
  const listeners = new Set<(state: RadioState) => void>();

  const currentPreset = (): RadioStation | null =>
    stations.find(s => s.id === stationId) ??
    (stationId === CUSTOM_STATION_ID ? null : stations[0]!);

  const persist = (): void =>
    saveRadio(storage, { stationId, volume, customUrl, power: wantsPower });

  const buildState = (): RadioState => {
    if (stationId === CUSTOM_STATION_ID) {
      return {
        on: wantsPower,
        power,
        status,
        stationId,
        stationName: 'Власний потік',
        frequency: 'STREAM',
        genre: customUrl ? new URL(customUrl).hostname : 'HTTPS',
        streamUrl: activeUrl || customUrl,
        customUrl,
        volume,
        error,
      };
    }
    const preset = currentPreset() ?? stations[0]!;
    return {
      on: wantsPower,
      power,
      status,
      stationId: preset.id,
      stationName: preset.name,
      frequency: preset.frequency,
      genre: preset.genre,
      streamUrl: activeUrl || preset.url,
      customUrl,
      volume,
      error,
    };
  };

  const notify = (): void => {
    if (disposed) return;
    const snap = buildState();
    for (const listener of listeners) listener(snap);
  };

  const clearStallTimer = (): void => {
    if (stallTimer !== null) {
      clearTimeout(stallTimer);
      stallTimer = null;
    }
  };

  const audible = (): boolean =>
    !master?.muted && !master?.worldMuted && master?.volume !== 0 && volume !== 0;
  const connected = (): boolean => !disposed && power && status !== 'muted';

  const syncElementVolume = (): void => {
    if (!audio) return;
    const muted = master?.muted === true || master?.worldMuted === true;
    const masterVol = master ? clampRadioVolume(master.volume) : 1;
    audio.muted = muted;
    audio.volume = muted ? 0 : clampRadioVolume(volume * masterVol);
  };

  const stopStream = (): void => {
    clearStallTimer();
    if (!audio) return;
    try {
      audio.pause();
      if (audio.removeAttribute) audio.removeAttribute('src');
      else audio.src = '';
      audio.load();
    } catch {
      // Some minimal test stubs throw on load/pause after detach.
    }
  };

  const goSilent = (): void => {
    autoAttempt = false;
    generation++;
    power = false;
    status = 'off';
    error = null;
    stopStream();
  };

  const playStaticClick = (): void => {
    master?.play({ sound: 'radio-tune', gain: 0.16 }, voice => {
      noiseBurst(voice, {
        filter: 'bandpass',
        fromHz: 1400,
        toHz: 2400,
        q: 2.2,
        seconds: 0.09,
        gain: 0.5,
      });
    });
  };

  const handleFailure = (gen: number, blockedByAutoplay = false): void => {
    if (gen !== generation || !connected()) return;
    if (blockedByAutoplay && autoAttempt) {
      // Autoplay without a user gesture: stay quiet, autoStart() retries on the next one.
      power = false;
      status = 'off';
      error = null;
      stopStream();
      notify();
      return;
    }
    if (blockedByAutoplay) {
      power = false;
      status = 'error';
      error = 'Натисни «Увімкнути», щоб дозволити звук у браузері.';
      stopStream();
      notify();
      return;
    }
    const preset = currentPreset();
    if (!tryingFallback && preset?.fallbackUrl) {
      tune(true);
      return;
    }
    power = false;
    status = 'error';
    error = 'Не вдалося підключитися до станції. Спробуй іншу або повтори.';
    stopStream();
    notify();
  };

  // Local programmes follow the dial even when the car is parked or another station is playing.
  const onMetadata = (): void => {
    if (!connected() || !audio?.loop || !Number.isFinite(audio.duration) || audio.duration <= 0)
      return;
    audio.currentTime = (Date.now() / 1000) % audio.duration;
  };

  const onPlaying = (): void => {
    if (!connected()) return;
    clearStallTimer();
    status = 'playing';
    error = null;
    notify();
  };

  const onWaiting = (): void => {
    if (!connected()) return;
    if (status !== 'loading') {
      status = 'loading';
      notify();
    }
  };

  const onError = (): void => {
    handleFailure(generation);
  };

  const ensureAudio = (): RadioAudioElement | null => {
    if (audio) return audio;
    const created = createAudio();
    if (!created) return null;
    created.preload = 'none';
    created.addEventListener('loadedmetadata', onMetadata);
    created.addEventListener('playing', onPlaying);
    created.addEventListener('waiting', onWaiting);
    created.addEventListener('error', onError);
    audio = created;
    syncElementVolume();
    return audio;
  };

  const tune = (useFallback = false, playClick = !useFallback): void => {
    if (disposed) return;
    const preset = currentPreset();
    const url =
      stationId === CUSTOM_STATION_ID
        ? customUrl
        : useFallback
          ? (preset?.fallbackUrl ?? '')
          : (preset?.url ?? '');
    if (!url) {
      power = false;
      status = 'error';
      error = 'Не задано адресу потоку.';
      notify();
      return;
    }

    const gen = ++generation;
    clearStallTimer();
    tryingFallback = useFallback;
    activeUrl = url;
    power = true;
    error = null;
    // Keep the car's power switch on without opening a stream or starting its timeout.
    if (autoAttempt && !audible()) {
      status = 'muted';
      if (useFallback) stopStream();
      notify();
      return;
    }
    status = 'loading';
    if (playClick) playStaticClick();
    notify();

    const el = ensureAudio();
    if (!el) return;
    syncElementVolume();
    el.loop = preset?.local === true;
    el.src = url;
    stallTimer = setTimeout(() => handleFailure(gen), connectTimeoutMs);

    try {
      const res = el.play();
      if (res && typeof (res as Promise<void>).catch === 'function') {
        void (res as Promise<void>).catch((err: unknown) => {
          const name = (err as { name?: string } | null)?.name;
          if (name === 'AbortError') return;
          handleFailure(gen, name === 'NotAllowedError');
        });
      }
    } catch (err) {
      const name = (err as { name?: string } | null)?.name;
      if (name !== 'AbortError') {
        handleFailure(gen, name === 'NotAllowedError');
      }
    }
  };

  const volumeChanged = (): void => {
    if (status === 'muted' && audible()) return tune(tryingFallback, false);
    syncElementVolume();
    notify();
  };
  const unsubscribeMaster = master?.onChange(volumeChanged);

  return {
    getState: buildState,
    onChange(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    turnOn() {
      if (disposed) return;
      autoAttempt = false;
      if (!wantsPower) {
        wantsPower = true;
        persist();
      }
      if (power && (status === 'playing' || status === 'loading')) return;
      tune(false, true);
    },
    autoStart() {
      if (disposed || !wantsPower || power) return;
      autoAttempt = true;
      tune(false, false);
    },
    turnOff() {
      if (disposed) return;
      goSilent();
      if (wantsPower) {
        wantsPower = false;
        persist();
      }
      notify();
    },
    tuneIn(choice) {
      if (disposed) return;
      goSilent();
      if (choice?.customUrl) customUrl = parseCustomRadioUrl(choice.customUrl) ?? customUrl;
      stationId = known(choice?.stationId) ? choice!.stationId : defaultStation;
      wantsPower = choice?.on ?? true;
      activeUrl = '';
      if (wantsPower) this.autoStart();
      else notify();
    },
    suspend() {
      if (disposed) return;
      goSilent();
      notify();
    },
    togglePower() {
      if (power && status !== 'error') this.turnOff();
      else this.turnOn();
    },
    selectStation(id, autoPlay = true) {
      if (disposed) return;
      autoAttempt = false;
      if (id === CUSTOM_STATION_ID) {
        if (!customUrl) return;
        stationId = CUSTOM_STATION_ID;
      } else {
        if (!stations.some(s => s.id === id)) return;
        stationId = id;
      }
      activeUrl = '';
      error = null;
      if (autoPlay) wantsPower = true;
      persist();
      if (autoPlay || power) tune(false, true);
      else notify();
    },
    nextStation() {
      if (disposed) return;
      const idx = stations.findIndex(s => s.id === stationId);
      const next = idx < 0 ? 0 : (idx + 1) % stations.length;
      this.selectStation(stations[next]!.id, true);
    },
    prevStation() {
      if (disposed) return;
      const idx = stations.findIndex(s => s.id === stationId);
      const prev = idx < 0 ? stations.length - 1 : (idx - 1 + stations.length) % stations.length;
      this.selectStation(stations[prev]!.id, true);
    },
    playCustomUrl(rawUrl) {
      if (disposed) return false;
      const parsed = parseCustomRadioUrl(rawUrl);
      if (!parsed) {
        error = youtubePage(rawUrl)
          ? 'YouTube потребує відеоплеєра. Для радіо потрібне пряме посилання на аудіопотік.'
          : 'Введіть коректну HTTPS-адресу потоку.';
        notify();
        return false;
      }
      customUrl = parsed;
      stationId = CUSTOM_STATION_ID;
      activeUrl = parsed;
      error = null;
      wantsPower = true;
      persist();
      tune(false, true);
      return true;
    },
    setVolume(nextVolume) {
      if (disposed) return;
      volume = clampRadioVolume(nextVolume);
      persist();
      volumeChanged();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      generation++;
      unsubscribeMaster?.();
      stopStream();
      if (audio) {
        audio.removeEventListener('loadedmetadata', onMetadata);
        audio.removeEventListener('playing', onPlaying);
        audio.removeEventListener('waiting', onWaiting);
        audio.removeEventListener('error', onError);
        audio = null;
      }
      listeners.clear();
    },
  };
}
