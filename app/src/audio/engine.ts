// The one shared audio engine: a lazily created AudioContext (made and resumed on the player's
// first gesture, never before), a white-noise buffer, master volume and mute (persisted).
// Every procedural sound goes through `play`, which also logs to `played` (the `__bell.audio` test surface) when no AudioContext exists at all
// (unit tests, headless), so tests never depend on the audio device.
import { clampVolume, loadSettings, saveSettings, type StorageLike } from './settings';
import type { Voice } from './synth';

/** Entries kept in `played`. */
export const PLAYED_LOG_SIZE = 50;
const GESTURE_EVENTS = ['pointerdown', 'keydown', 'touchstart'] as const;

export interface PlayRequest {
  /** name shown in the log, e.g. 'radio-tune' */
  sound: string;
  /** 0..1, multiplies the sound's own level; default 1 */
  gain?: number;
}

export interface PlayedEntry {
  sound: string;
  /** level 0..1 before the master volume */
  gain: number;
  /** engine clock, ms */
  at: number;
}

/** `window.__bell.audio` */
export interface AudioDebug {
  muted: boolean;
  volume: number;
  played: PlayedEntry[];
}

/** The part of `window` the engine listens on for the first gesture. */
export interface GestureTarget {
  addEventListener(name: string, listener: () => void, capture?: boolean): void;
  removeEventListener(name: string, listener: () => void, capture?: boolean): void;
}

export interface EngineDeps {
  /** default: the browser's AudioContext, if any */
  audioContext?: (new () => AudioContext) | null;
  storage?: StorageLike | null;
  /** URL query string, default `location.search` */
  search?: string;
  now?: () => number;
  /** listen for the first gesture on `window` (default: when `window` exists) */
  gestureTarget?: GestureTarget | null;
}

export interface AudioEngine {
  /** Plays a sound; `render` makes the noise. False when muted. */
  play(request: PlayRequest, render?: (voice: Voice) => void): boolean;
  /** Called on the first player gesture: creates and resumes the AudioContext. */
  unlock(): void;
  readonly muted: boolean;
  readonly volume: number;
  setMuted(muted: boolean): void;
  setVolume(volume: number): void;
  /** Scales the game's own sounds for a while, 1 = as set; not saved. */
  setDuck(share: number): void;
  /** Notified after every volume/mute change. */
  onChange(listener: () => void): () => void;
  debug(): AudioDebug;
  dispose(): void;
}

export function createAudioEngine(deps: EngineDeps = {}): AudioEngine {
  const Ctor =
    deps.audioContext !== undefined
      ? deps.audioContext
      : ((globalThis as { AudioContext?: typeof AudioContext }).AudioContext ?? null);
  const storage =
    deps.storage !== undefined
      ? deps.storage
      : (() => {
          try {
            return typeof localStorage === 'undefined' ? null : localStorage;
          } catch {
            return null;
          }
        })();
  const search = deps.search ?? (typeof location === 'undefined' ? '' : location.search);
  const now = deps.now ?? (() => performance.now());
  const gestureTarget =
    deps.gestureTarget !== undefined
      ? deps.gestureTarget
      : typeof window === 'undefined'
        ? null
        : window;

  const settings = loadSettings(storage, search);
  const played: PlayedEntry[] = [];
  const listeners = new Set<() => void>();
  let unlocked = false;
  let duck = 1;
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;

  const applyVolume = (): void => {
    if (master) master.gain.value = settings.muted ? 0 : settings.volume * duck;
  };

  const ensureContext = (): AudioContext | null => {
    if (ctx || !unlocked || !Ctor) return ctx;
    try {
      ctx = new Ctor();
      master = ctx.createGain();
      master.connect(ctx.destination);
      applyVolume();
      const length = ctx.sampleRate; // one second of white noise, reused by every sound
      noise = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    } catch {
      ctx = null;
      master = null;
      noise = null;
    }
    return ctx;
  };

  const resume = (c: AudioContext): void => {
    if (c.state !== 'running') void c.resume().catch(() => undefined);
  };

  const unlock = (): void => {
    unlocked = true;
    const c = ensureContext();
    if (c) resume(c);
    detachGestures();
  };
  const detachGestures = (): void => {
    for (const name of GESTURE_EVENTS) gestureTarget?.removeEventListener(name, unlock, true);
  };
  for (const name of GESTURE_EVENTS) gestureTarget?.addEventListener(name, unlock, true);

  const trackVoice = (c: AudioContext, out: GainNode) => {
    const nodes: AudioNode[] = [out];
    const cleanups: (() => void)[] = [];
    let pending = 0;
    let finished = false;
    let closed = false;
    const finish = (): void => {
      if (closed) return;
      closed = true;
      for (const off of cleanups) off();
      cleanups.length = 0;
      for (const node of nodes) {
        try {
          node.disconnect?.();
        } catch {
          // Already disconnected or torn down with the context.
        }
      }
      nodes.length = 0;
    };
    const keep = <T extends AudioNode>(node: T): T => {
      nodes.push(node);
      return node;
    };
    const watch = <T extends AudioScheduledSourceNode>(source: T): T => {
      keep(source);
      if (typeof source.addEventListener !== 'function') return source;
      pending++;
      const onEnded = (): void => {
        source.removeEventListener('ended', onEnded);
        if (--pending === 0 && finished) finish();
      };
      source.addEventListener('ended', onEnded);
      cleanups.push(() => source.removeEventListener('ended', onEnded));
      return source;
    };
    const proxy = new Proxy(c, {
      get(target, prop) {
        if (prop === 'createOscillator') return () => watch(target.createOscillator());
        if (prop === 'createBufferSource') return () => watch(target.createBufferSource());
        if (prop === 'createGain') return () => keep(target.createGain());
        if (prop === 'createBiquadFilter') return () => keep(target.createBiquadFilter());
        if (prop === 'createStereoPanner') return () => keep(target.createStereoPanner());
        const value = Reflect.get(target, prop, target);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
    return {
      ctx: proxy,
      done() {
        finished = true;
        if (pending === 0) finish();
      },
      abort: finish,
    };
  };

  const play = ({ sound, gain = 1 }: PlayRequest, render?: (voice: Voice) => void): boolean => {
    if (settings.muted) return false;
    played.push({ sound, gain, at: now() });
    if (played.length > PLAYED_LOG_SIZE) played.splice(0, played.length - PLAYED_LOG_SIZE);
    const c = ensureContext();
    if (!c || !master || !noise || !render) return true;
    resume(c);
    let tracked: ReturnType<typeof trackVoice> | null = null;
    try {
      const out = c.createGain();
      tracked = trackVoice(c, out);
      out.gain.value = gain;
      out.connect(master);
      render({ ctx: tracked.ctx, out, noise, t: c.currentTime });
      tracked.done();
    } catch {
      // A sound must never break the game loop.
      tracked?.abort();
    }
    return true;
  };

  const notify = (): void => {
    for (const cb of [...listeners]) cb();
  };

  return {
    play,
    unlock,
    get muted() {
      return settings.muted;
    },
    get volume() {
      return settings.volume;
    },
    setMuted(muted) {
      settings.muted = muted;
      applyVolume();
      saveSettings(storage, settings);
      notify();
    },
    setVolume(volume) {
      settings.volume = clampVolume(volume);
      applyVolume();
      saveSettings(storage, settings);
      notify();
    },
    setDuck(share) {
      duck = share;
      applyVolume();
    },
    onChange(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    debug() {
      return {
        get muted() {
          return settings.muted;
        },
        get volume() {
          return settings.volume;
        },
        played,
      };
    },
    dispose() {
      detachGestures();
      void ctx?.close().catch(() => undefined);
      ctx = null;
      master = null;
      noise = null;
      listeners.clear();
    },
  };
}

let shared: AudioEngine | null = null;

/** The engine every sound module uses (one AudioContext for the whole page). */
export function getAudioEngine(): AudioEngine {
  shared ??= createAudioEngine();
  return shared;
}
