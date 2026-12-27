import { expect, test } from 'bun:test';
import { createAudioEngine, PLAYED_LOG_SIZE } from '../../src/audio/engine';
import {
  DEFAULT_VOLUME,
  MUTED_KEY,
  VOLUME_KEY,
  audioControlsShown,
  audioEnabledByUrl,
  loadSettings,
} from '../../src/audio/settings';

const BEEP = { sound: 'beep' } as const;

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    data,
  };
}

const quiet = { audioContext: null, storage: null, gestureTarget: null, search: '' } as const;

/** Minimal AudioContext double: counts creation, resume and sources. */
function fakeContext() {
  const stats = { created: 0, resumed: 0, started: 0 };
  const targets: number[] = [];
  const node = (): Record<string, unknown> => {
    const n: Record<string, unknown> = {
      connect: (to: unknown) => to,
      gain: {
        value: 1,
        setTargetAtTime(value: number) {
          targets.push(value);
        },
        setValueAtTime() {},
        linearRampToValueAtTime() {},
        exponentialRampToValueAtTime() {},
      },
      frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, value: 0 },
      Q: { value: 0 },
      pan: { value: 0 },
      start: () => void stats.started++,
      stop() {},
    };
    return n;
  };
  class Fake {
    sampleRate = 100;
    currentTime = 0;
    state = 'suspended';
    destination = node();
    constructor() {
      stats.created++;
    }
    resume() {
      stats.resumed++;
      return Promise.resolve();
    }
    close() {
      return Promise.resolve();
    }
    createBuffer() {
      return { getChannelData: () => new Float32Array(100) };
    }
    createGain = node;
    createStereoPanner = node;
    createOscillator = node;
    createBufferSource = node;
    createBiquadFilter = node;
  }
  return { Ctor: Fake as unknown as new () => AudioContext, stats, targets };
}

test('temporary world silence keeps foreground clicks and restores the current cinema mix', () => {
  const { Ctor, targets } = fakeContext();
  const engine = createAudioEngine({ ...quiet, audioContext: Ctor });
  engine.unlock();
  engine.setDuck(0.2);
  engine.setWorldMuted(true);
  expect(engine.play(BEEP)).toBeFalse();
  expect(engine.play({ sound: 'metronome', foreground: true })).toBeTrue();
  engine.setDuck(1);
  expect(targets).toEqual([0.2, 0]);
  engine.setWorldMuted(false);
  expect(targets).toEqual([0.2, 0, 1]);
  expect(engine.play(BEEP)).toBeTrue();
  engine.setMuted(true);
  expect(engine.play({ sound: 'metronome', foreground: true })).toBeFalse();
  engine.dispose();
});

test('settings: defaults, restore, clamp, garbage, no storage and a throwing storage', () => {
  expect(loadSettings(null, '')).toEqual({ volume: DEFAULT_VOLUME, muted: false });
  expect(loadSettings(memoryStorage({ [VOLUME_KEY]: '0.3', [MUTED_KEY]: '1' }), '')).toEqual({
    volume: 0.3,
    muted: true,
  });
  expect(loadSettings(memoryStorage({ [VOLUME_KEY]: '7' }), '').volume).toBe(1);
  expect(loadSettings(memoryStorage({ [VOLUME_KEY]: 'loud' }), '').volume).toBe(DEFAULT_VOLUME);
  const throwing = {
    getItem: () => {
      throw new Error('denied');
    },
    setItem: () => {
      throw new Error('denied');
    },
  };
  expect(loadSettings(throwing, '')).toEqual({ volume: DEFAULT_VOLUME, muted: false });
  // Setting on a broken storage must not throw either.
  const engine = createAudioEngine({ ...quiet, storage: throwing });
  engine.setVolume(0.5);
  expect(engine.volume).toBe(0.5);
});

test('?audio=0 mutes without erasing the saved choice; ?hud=0 only hides the controls', () => {
  expect(audioEnabledByUrl('?audio=0')).toBe(false);
  expect(audioEnabledByUrl('?audio=1')).toBe(true);
  expect(audioEnabledByUrl('')).toBe(true);
  expect(audioControlsShown('?hud=0')).toBe(false);
  expect(audioControlsShown('')).toBe(true);
  const storage = memoryStorage({ [VOLUME_KEY]: '0.4', [MUTED_KEY]: '0' });
  const engine = createAudioEngine({ ...quiet, storage, search: '?audio=0&hud=0' });
  expect(engine.muted).toBe(true);
  expect(engine.play({ sound: 'beep' })).toBe(false);
  expect(engine.debug().played).toEqual([]);
  expect(storage.data.get(MUTED_KEY)).toBe('0');
  // ?hud=0 alone keeps the sound on.
  expect(createAudioEngine({ ...quiet, search: '?hud=0' }).muted).toBe(false);
});

test('volume and mute persist and come back in a new engine', () => {
  const storage = memoryStorage();
  const first = createAudioEngine({ ...quiet, storage });
  first.setVolume(0.35);
  first.setMuted(true);
  const second = createAudioEngine({ ...quiet, storage });
  expect(second.volume).toBe(0.35);
  expect(second.muted).toBe(true);
  expect(second.debug()).toMatchObject({ muted: true, volume: 0.35 });
  let notified = 0;
  second.onChange(() => notified++);
  second.setMuted(false);
  expect(notified).toBe(1);
});

test('without an AudioContext sounds are only logged, 50 at most', () => {
  const engine = createAudioEngine({ ...quiet, now: () => 7 });
  expect(engine.play({ ...BEEP, gain: 0.5 })).toBe(true);
  expect(engine.debug().played).toEqual([{ sound: 'beep', gain: 0.5, at: 7 }]);
  for (let i = 0; i < 100; i++) engine.play(BEEP);
  expect(engine.debug().played.length).toBe(PLAYED_LOG_SIZE);
});

test('the AudioContext is created and resumed only on the first gesture', () => {
  const { Ctor, stats } = fakeContext();
  const handlers = new Map<string, () => void>();
  const target = {
    addEventListener: (name: string, fn: () => void) => void handlers.set(name, fn),
    removeEventListener: (name: string) => void handlers.delete(name),
  };
  const engine = createAudioEngine({ ...quiet, audioContext: Ctor, gestureTarget: target });
  engine.play(BEEP);
  expect(stats.created).toBe(0); // logged, but no context before a gesture
  expect(engine.debug().played).toHaveLength(1);
  handlers.get('keydown')!();
  expect(stats.created).toBe(1);
  expect(stats.resumed).toBe(1);
  expect(handlers.size).toBe(0); // gesture listeners are gone
  engine.play(BEEP, voice => voice.ctx.createOscillator().start());
  expect(stats.created).toBe(1); // one shared context for every module
  expect(stats.started).toBeGreaterThan(0);
});

test('muted input leaves the device closed until an audible setting is chosen', () => {
  for (const search of ['', '?audio=0']) {
    const { Ctor, stats } = fakeContext();
    const engine = createAudioEngine({ ...quiet, audioContext: Ctor, search });
    if (!search) engine.setMuted(true);
    for (let i = 0; i < 5; i++) {
      engine.unlock();
      expect(engine.play(BEEP)).toBe(false);
    }
    expect(stats.created).toBe(0);
    expect(stats.resumed).toBe(0);
    engine.setVolume(0.9);
    expect(stats.created).toBe(0);
    engine.setMuted(false);
    expect(stats.created).toBe(1);
    expect(stats.resumed).toBe(1);
    engine.play(BEEP, voice => voice.ctx.createOscillator().start());
    expect(stats.started).toBe(1);
    engine.setMuted(true);
    engine.setMuted(false);
    expect(stats.created).toBe(1);
    engine.dispose();
  }
});

test('zero volume keeps the debug log without building unheard sources', () => {
  const { Ctor, stats } = fakeContext();
  const storage = memoryStorage({ [VOLUME_KEY]: '0' });
  const engine = createAudioEngine({ ...quiet, audioContext: Ctor, storage });
  engine.unlock();
  expect(engine.play(BEEP, voice => voice.ctx.createOscillator().start())).toBe(true);
  expect(engine.debug().played).toHaveLength(1);
  expect(stats.created).toBe(0);
  expect(stats.started).toBe(0);
  engine.setVolume(0.4);
  expect(stats.created).toBe(1);
  engine.setVolume(0);
  engine.play(BEEP, voice => voice.ctx.createOscillator().start());
  expect(stats.started).toBe(0);
  engine.setVolume(1);
  engine.play(BEEP, voice => voice.ctx.createOscillator().start());
  expect(stats.started).toBe(1);
  expect(stats.created).toBe(1);
  engine.dispose();
});

test('settings never open an audio device before a gesture or reopen it after disposal', () => {
  const { Ctor, stats } = fakeContext();
  const engine = createAudioEngine({ ...quiet, audioContext: Ctor });
  engine.setMuted(true);
  engine.setVolume(1);
  engine.setMuted(false);
  expect(stats.created).toBe(0);
  engine.setMuted(true);
  engine.unlock();
  engine.dispose();
  engine.setMuted(false);
  engine.unlock();
  engine.play(BEEP);
  expect(stats.created).toBe(0);
});
