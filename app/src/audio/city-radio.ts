// Online FM radio controller for the Okhtyrka city simulator.
// Uses plain <audio> without crossOrigin so public Icecast/MP3/AAC streams without CORS headers
// still play cleanly in browsers; authentic FM tuning static comes from the shared Web Audio mixer.
import type { AudioEngine } from './engine';
import { CITY_RADIO_STATIONS, parseCustomRadioUrl, type RadioStation } from './radio-stations';
import type { StorageLike } from './settings';
import { noiseBurst } from './synth';

export const CITY_RADIO_STORAGE_KEY = 'bell-city-radio-v1';
export const CUSTOM_STATION_ID = 'custom';
export const RADIO_CONNECT_TIMEOUT_MS = 9000;
const DEFAULT_VOLUME = 0.45;
/** The city starts on Radio ROKS, switched on, unless the player turned the radio off. */
export const DEFAULT_STATION_ID = 'radio-roks';

export type RadioStatus = 'off' | 'loading' | 'playing' | 'error';

export interface RadioState {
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
  selectStation(id: string, autoPlay?: boolean): void;
  nextStation(): void;
  prevStation(): void;
  playCustomUrl(rawUrl: string): boolean;
  setVolume(volume: number): void;
  dispose(): void;
}

export interface CityRadioDeps {
  stations?: readonly RadioStation[];
  masterAudio?: Pick<AudioEngine, 'muted' | 'volume' | 'onChange' | 'play'>;
  storage?: StorageLike | null;
  createAudio?: () => RadioAudioElement | null;
  connectTimeoutMs?: number;
}

interface PersistedRadio {
  stationId?: unknown;
  power?: unknown;
  volume?: unknown;
  customUrl?: unknown;
}

const clamp01 = (v: number): number =>
  Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : DEFAULT_VOLUME;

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

  let stationId = stations.some(s => s.id === DEFAULT_STATION_ID)
    ? DEFAULT_STATION_ID
    : stations[0]!.id;
  /** The player's on/off choice; the radio is on by default. */
  let wantsPower = true;
  /** An autoplay attempt the browser blocked: retried quietly on the next gesture. */
  let autoAttempt = false;
  let customUrl = '';
  let volume = DEFAULT_VOLUME;

  try {
    const raw = storage?.getItem(CITY_RADIO_STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw) as PersistedRadio;
      if (typeof saved.volume === 'number') volume = clamp01(saved.volume);
      if (saved.power === false) wantsPower = false;
      if (typeof saved.customUrl === 'string') {
        const valid = parseCustomRadioUrl(saved.customUrl);
        if (valid) customUrl = valid;
      }
      if (typeof saved.stationId === 'string') {
        if (saved.stationId === CUSTOM_STATION_ID && customUrl) {
          stationId = CUSTOM_STATION_ID;
        } else if (stations.some(s => s.id === saved.stationId)) {
          stationId = saved.stationId;
        }
      }
    }
  } catch {
    // Ignore corrupt or private storage; defaults stand.
  }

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

  const persist = (): void => {
    try {
      storage?.setItem(
        CITY_RADIO_STORAGE_KEY,
        JSON.stringify({ stationId, volume, customUrl, power: wantsPower }),
      );
    } catch {
      // Storage unavailable (private browsing / quota).
    }
  };

  const buildState = (): RadioState => {
    if (stationId === CUSTOM_STATION_ID) {
      return {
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

  const syncElementVolume = (): void => {
    if (!audio) return;
    const muted = master?.muted === true;
    const masterVol = master ? clamp01(master.volume) : 1;
    audio.muted = muted;
    audio.volume = muted ? 0 : clamp01(volume * masterVol);
  };

  const stopStream = (): void => {
    clearStallTimer();
    if (!audio) return;
    try {
      audio.pause();
      audio.removeAttribute?.('src');
      audio.src = '';
      audio.load();
    } catch {
      // Some minimal test stubs throw on load/pause after detach.
    }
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
    if (disposed || gen !== generation || !power) return;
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

  const onPlaying = (): void => {
    if (disposed || !power) return;
    clearStallTimer();
    status = 'playing';
    error = null;
    notify();
  };

  const onWaiting = (): void => {
    if (disposed || !power || status === 'error') return;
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
    status = 'loading';
    error = null;
    if (playClick) playStaticClick();
    notify();

    const el = ensureAudio();
    if (!el) return;
    syncElementVolume();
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

  const unsubscribeMaster = master?.onChange(() => {
    syncElementVolume();
    notify();
  });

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
      if (disposed || !wantsPower) return;
      if (power && (status === 'playing' || status === 'loading')) return;
      autoAttempt = true;
      tune(false, false);
    },
    turnOff() {
      if (disposed) return;
      autoAttempt = false;
      if (wantsPower) {
        wantsPower = false;
        persist();
      }
      generation++;
      power = false;
      status = 'off';
      error = null;
      stopStream();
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
        error = 'Введіть коректну HTTPS-адресу потоку.';
        notify();
        return false;
      }
      customUrl = parsed;
      stationId = CUSTOM_STATION_ID;
      activeUrl = parsed;
      error = null;
      persist();
      tune(false, true);
      return true;
    },
    setVolume(nextVolume) {
      if (disposed) return;
      volume = clamp01(nextVolume);
      syncElementVolume();
      persist();
      notify();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      generation++;
      unsubscribeMaster?.();
      stopStream();
      if (audio) {
        audio.removeEventListener('playing', onPlaying);
        audio.removeEventListener('waiting', onWaiting);
        audio.removeEventListener('error', onError);
        audio = null;
      }
      listeners.clear();
    },
  };
}
