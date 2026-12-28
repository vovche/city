import { describe, expect, test } from 'bun:test';
import { createAudioEngine } from '../../src/audio/engine';
import {
  CITY_RADIO_STORAGE_KEY,
  createCityRadio,
  CUSTOM_STATION_ID,
  DEFAULT_STATION_ID,
  type RadioAudioElement,
} from '../../src/audio/city-radio';
import { CITY_RADIO_STATIONS, parseCustomRadioUrl } from '../../src/audio/radio-stations';
import { CAR_RADIO_STORAGE_KEY, createCarRadioMemory } from '../../src/audio/radio-store';
import type { StorageLike } from '../../src/audio/settings';

function memoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
  };
}

class FakeAudio implements RadioAudioElement {
  src = '';
  preload = 'auto';
  loop = false;
  duration = Infinity;
  currentTime = 0;
  volume = 1;
  muted = false;
  pauseCount = 0;
  loadCount = 0;
  playCalls: string[] = [];
  private listeners = new Map<string, Set<() => void>>();

  constructor(private readonly playImpl?: (el: FakeAudio) => Promise<void> | void) {}

  addEventListener(type: string, listener: () => void): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(listener);
  }

  removeEventListener(type: string, listener: () => void): void {
    this.listeners.get(type)?.delete(listener);
  }

  removeAttribute(name: string): void {
    if (name === 'src') this.src = '';
  }

  emit(type: string): void {
    for (const listener of this.listeners.get(type) ?? []) listener();
  }

  play(): Promise<void> | void {
    this.playCalls.push(this.src);
    return this.playImpl?.(this);
  }

  pause(): void {
    this.pauseCount++;
  }

  load(): void {
    this.loadCount++;
  }
}

function fakeAudioFactory(playImpl?: (el: FakeAudio) => Promise<void> | void) {
  const created: FakeAudio[] = [];
  return {
    created,
    createAudio: (): RadioAudioElement => {
      const el = new FakeAudio(playImpl);
      created.push(el);
      return el;
    },
  };
}

describe('radio stations catalogue and URL validator', () => {
  test('stations have unique IDs, labels and local audio or HTTPS streams', () => {
    expect(CITY_RADIO_STATIONS.filter(s => !s.local)).toHaveLength(15);
    const ids = new Set<string>();
    for (const st of CITY_RADIO_STATIONS) {
      expect(ids.has(st.id)).toBe(false);
      ids.add(st.id);
      expect(st.name.length).toBeGreaterThan(0);
      expect(st.frequency.length).toBeGreaterThan(0);
      expect(st.genre.length).toBeGreaterThan(0);
      if (st.local) expect(st.url.startsWith('/assets/radio/')).toBe(true);
      else expect(st.url.startsWith('https://')).toBe(true);
      if (st.fallbackUrl) expect(st.fallbackUrl.startsWith('https://')).toBe(true);
    }
  });

  test('parseCustomRadioUrl accepts HTTPS and localhost HTTP only', () => {
    expect(parseCustomRadioUrl('  https://stream.example.ua/live.mp3  ')).toBe(
      'https://stream.example.ua/live.mp3',
    );
    expect(parseCustomRadioUrl('http://127.0.0.1:8080/radio')).toBe('http://127.0.0.1:8080/radio');
    expect(parseCustomRadioUrl('http://localhost:8000/stream')).toBe(
      'http://localhost:8000/stream',
    );
    expect(parseCustomRadioUrl('http://example.com/stream.mp3')).toBeNull();
    expect(parseCustomRadioUrl('javascript:alert(1)')).toBeNull();
    expect(parseCustomRadioUrl('data:audio/mp3,abc')).toBeNull();
    expect(parseCustomRadioUrl('not a url')).toBeNull();
    expect(parseCustomRadioUrl('   ')).toBeNull();
  });
});

describe('createCityRadio', () => {
  test('starts off with lazy audio creation and plays tuning click when powered on', () => {
    const masterAudio = createAudioEngine({
      audioContext: null,
      storage: null,
      gestureTarget: null,
    });
    const audioSpy = fakeAudioFactory();
    const storage = memoryStorage();
    const radio = createCityRadio({ masterAudio, storage, createAudio: audioSpy.createAudio });

    expect(radio.getState().power).toBe(false);
    expect(radio.getState().status).toBe('off');
    expect(audioSpy.created.length).toBe(0);

    radio.turnOn();
    expect(audioSpy.created.length).toBe(1);
    const el = audioSpy.created[0]!;
    expect(el.src).toBe(CITY_RADIO_STATIONS.find(s => s.id === DEFAULT_STATION_ID)!.url);
    expect(radio.getState().status).toBe('loading');
    expect(masterAudio.debug().played.some(entry => entry.sound === 'radio-tune')).toBe(true);

    el.emit('playing');
    expect(radio.getState().status).toBe('playing');
    expect(radio.getState().error).toBeNull();

    radio.turnOff();
    expect(radio.getState().power).toBe(false);
    expect(radio.getState().status).toBe('off');
    expect(el.src).toBe('');
    expect(el.pauseCount).toBe(1);
    expect(el.loadCount).toBe(1);
    radio.dispose();
  });

  test('local programmes loop on the wall clock; live streams never seek or loop', () => {
    const audioSpy = fakeAudioFactory();
    const radio = createCityRadio({ storage: null, createAudio: audioSpy.createAudio });
    const local = CITY_RADIO_STATIONS.filter(s => s.local);
    expect(local).toHaveLength(3);
    for (const station of local) {
      radio.selectStation(station.id);
      const el = audioSpy.created[0]!;
      expect(el.src).toBe(station.url);
      expect(el.loop).toBe(true);
      el.duration = 200;
      const before = Date.now() / 1000;
      el.emit('loadedmetadata');
      expect(el.currentTime).toBeCloseTo(before % el.duration, 1);
      el.emit('playing');
      expect(radio.getState().status).toBe('playing');
    }
    radio.selectStation('radio-roks');
    const el = audioSpy.created[0]!;
    expect(el.loop).toBe(false);
    el.currentTime = 0;
    el.emit('loadedmetadata');
    expect(el.currentTime).toBe(0);
    radio.dispose();
  });

  test('YouTube pages give a useful hint without interrupting the current station', () => {
    const audioSpy = fakeAudioFactory();
    const radio = createCityRadio({ storage: null, createAudio: audioSpy.createAudio });
    radio.selectStation('lofi-vorskla');
    for (const url of [
      'https://www.youtube.com/playlist?list=X',
      'https://music.youtube.com/watch?v=X',
      'https://youtu.be/X',
    ]) {
      expect(radio.playCustomUrl(url)).toBe(false);
      expect(radio.getState().error).toContain('YouTube');
    }
    expect(radio.getState().stationId).toBe('lofi-vorskla');
    expect(audioSpy.created[0]!.playCalls).toHaveLength(1);
    radio.dispose();
  });

  test('falls back automatically to fallbackUrl before reporting Ukrainian error', () => {
    const audioSpy = fakeAudioFactory();
    const radio = createCityRadio({
      storage: null,
      createAudio: audioSpy.createAudio,
      connectTimeoutMs: 60_000,
    });
    radio.selectStation('hit-fm', true);
    const el = audioSpy.created[0]!;
    expect(el.src).toBe('https://online.hitfm.ua/HitFM');

    el.emit('error');
    expect(el.src).toBe('https://online.hitfm.ua/HitFM_HD');
    expect(radio.getState().status).toBe('loading');

    el.emit('error');
    expect(radio.getState().power).toBe(false);
    expect(radio.getState().status).toBe('error');
    expect(radio.getState().error).toContain('Не вдалося підключитися');
    radio.dispose();
  });

  test('handles NotAllowedError rejection cleanly', async () => {
    const audioSpy = fakeAudioFactory(() =>
      Promise.reject(Object.assign(new Error('blocked'), { name: 'NotAllowedError' })),
    );
    const radio = createCityRadio({ storage: null, createAudio: audioSpy.createAudio });
    radio.turnOn();
    await new Promise(resolve => setTimeout(resolve, 10));
    expect(radio.getState().power).toBe(false);
    expect(radio.getState().status).toBe('error');
    expect(radio.getState().error).toContain('дозволити звук');
    radio.dispose();
  });

  test('cycles stations cleanly with wrap-around and syncs master volume/mute', () => {
    const masterAudio = createAudioEngine({
      audioContext: null,
      storage: null,
      gestureTarget: null,
    });
    masterAudio.setVolume(0.5);
    const audioSpy = fakeAudioFactory();
    const radio = createCityRadio({
      masterAudio,
      storage: null,
      createAudio: audioSpy.createAudio,
    });

    radio.selectStation(CITY_RADIO_STATIONS[0]!.id, false);
    radio.prevStation();
    expect(radio.getState().stationId).toBe(CITY_RADIO_STATIONS.at(-1)!.id);
    const el = audioSpy.created[0]!;
    expect(el.volume).toBeCloseTo(0.45 * 0.5, 4);

    radio.nextStation();
    expect(radio.getState().stationId).toBe(CITY_RADIO_STATIONS[0]!.id);

    radio.setVolume(0.8);
    expect(el.volume).toBeCloseTo(0.8 * 0.5, 4);

    masterAudio.setWorldMuted(true);
    expect(el.muted).toBe(true);
    expect(el.volume).toBe(0);
    expect(masterAudio.muted).toBe(false);
    masterAudio.setWorldMuted(false);
    expect(el.muted).toBe(false);
    expect(el.volume).toBeCloseTo(0.8 * 0.5, 4);

    masterAudio.setMuted(true);
    expect(el.muted).toBe(true);
    expect(el.volume).toBe(0);

    masterAudio.setMuted(false);
    expect(el.muted).toBe(false);
    expect(el.volume).toBeCloseTo(0.8 * 0.5, 4);
    radio.dispose();
  });

  test('persists station, volume, and custom URL while keeping power off on reload', () => {
    const storage = memoryStorage();
    const audioSpy = fakeAudioFactory();
    const radio1 = createCityRadio({ storage, createAudio: audioSpy.createAudio });

    expect(radio1.playCustomUrl('http://insecure.example/x.mp3')).toBe(false);
    expect(radio1.getState().error).toContain('HTTPS');

    expect(radio1.playCustomUrl('https://stream.example.ua/okhtyrka.mp3')).toBe(true);
    radio1.setVolume(0.7);
    radio1.selectStation('radio-roks', true);
    radio1.dispose();

    const radio2 = createCityRadio({ storage, createAudio: audioSpy.createAudio });
    expect(radio2.getState().power).toBe(false);
    expect(radio2.getState().status).toBe('off');
    expect(radio2.getState().stationId).toBe('radio-roks');
    expect(radio2.getState().volume).toBe(0.7);
    expect(radio2.getState().customUrl).toBe('https://stream.example.ua/okhtyrka.mp3');

    const raw = JSON.parse(storage.store.get(CITY_RADIO_STORAGE_KEY)!);
    expect(raw.stationId).toBe('radio-roks');
    radio2.selectStation(CUSTOM_STATION_ID, false);
    expect(radio2.getState().stationId).toBe(CUSTOM_STATION_ID);
    radio2.dispose();
  });

  test('defaults to Radio ROKS and autostarts unless the player turned it off', () => {
    const storage = memoryStorage();
    const audioSpy = fakeAudioFactory();
    const radio = createCityRadio({ storage, createAudio: audioSpy.createAudio });
    expect(radio.getState().stationId).toBe('radio-roks');
    radio.autoStart();
    expect(radio.getState().power).toBe(true);
    expect(audioSpy.created[0]!.src).toBe('https://online.radioroks.ua/RadioROKS');
    radio.turnOff();
    radio.dispose();

    const again = fakeAudioFactory();
    const radio2 = createCityRadio({ storage, createAudio: again.createAudio });
    radio2.autoStart();
    expect(radio2.getState().power).toBe(false);
    expect(again.created.length).toBe(0);
    radio2.turnOn();
    radio2.dispose();
    const third = createCityRadio({ storage, createAudio: fakeAudioFactory().createAudio });
    third.autoStart();
    expect(third.getState().power).toBe(true);
    third.dispose();
  });

  test('a browser-blocked autostart stays quiet and retries on the next call', async () => {
    let blocked = true;
    const audioSpy = fakeAudioFactory(() =>
      blocked
        ? Promise.reject(Object.assign(new Error('no gesture'), { name: 'NotAllowedError' }))
        : undefined,
    );
    const radio = createCityRadio({ storage: null, createAudio: audioSpy.createAudio });
    radio.autoStart();
    await Promise.resolve();
    await Promise.resolve();
    expect(radio.getState().status).toBe('off');
    expect(radio.getState().error).toBeNull();
    blocked = false;
    radio.autoStart();
    expect(radio.getState().power).toBe(true);
    expect(radio.getState().status).toBe('loading');
    radio.dispose();
  });

  test('leaving the car is silent but forgets nothing; the next car brings its own choice', () => {
    const storage = memoryStorage();
    const audioSpy = fakeAudioFactory();
    const radio = createCityRadio({ storage, createAudio: audioSpy.createAudio });
    radio.tuneIn(null);
    const el = audioSpy.created[0]!;
    el.emit('playing');
    expect(radio.getState()).toMatchObject({
      on: true,
      stationId: 'radio-roks',
      status: 'playing',
    });
    radio.selectStation('kiss-fm');
    radio.suspend();
    expect(radio.getState()).toMatchObject({ on: true, stationId: 'kiss-fm', status: 'off' });
    expect(el.src).toBe('');

    radio.tuneIn({ on: false, stationId: 'hit-fm' });
    expect(radio.getState()).toMatchObject({ on: false, stationId: 'hit-fm', status: 'off' });
    radio.selectStation('lux-fm');
    expect(radio.getState()).toMatchObject({ on: true, stationId: 'lux-fm', power: true });
    radio.tuneIn({ on: true, stationId: 'gone' });
    expect(radio.getState().stationId).toBe('radio-roks');
    radio.dispose();
  });
});

describe('muted radio autoplay', () => {
  const stations = ['one', 'two'].map(id => ({
    id,
    name: id,
    frequency: '',
    genre: '',
    url: 'https://example.invalid/' + id,
    fallbackUrl: 'https://example.invalid/backup',
  }));

  function muted(play?: (el: FakeAudio) => Promise<void> | void) {
    const master = createAudioEngine({
      search: '?audio=0',
      storage: null,
      audioContext: null,
      gestureTarget: null,
    });
    const audio = fakeAudioFactory(play);
    const radio = createCityRadio({
      storage: null,
      stations,
      masterAudio: master,
      createAudio: audio.createAudio,
    });
    return { master, radio, audio };
  }

  test('entering and switching cars starts only the current choice on unmute', () => {
    const { master, radio, audio } = muted();
    radio.tuneIn(null);
    radio.autoStart();
    radio.suspend();
    radio.tuneIn({ on: true, stationId: 'two' });
    expect(audio.created).toHaveLength(0);
    expect(radio.getState()).toMatchObject({
      on: true,
      power: true,
      status: 'muted',
      stationId: 'two',
    });
    master.setMuted(false);
    master.setVolume(0.5);
    radio.autoStart();
    expect(audio.created[0]!.playCalls).toEqual([stations[1]!.url]);
    radio.dispose();
  });

  test('leaving, switching off or disposing cancels a waiting start', () => {
    for (const cancel of ['suspend', 'togglePower', 'dispose'] as const) {
      const { master, radio, audio } = muted();
      radio.tuneIn(null);
      radio[cancel]();
      master.setMuted(false);
      expect(audio.created).toHaveLength(0);
      if (cancel === 'togglePower') expect(radio.getState().on).toBe(false);
      radio.dispose();
    }
  });

  test('waits for the world and both volume controls, then accepts a browser gesture retry', async () => {
    let blocked = true;
    const { master, radio, audio } = muted(() =>
      blocked ? Promise.reject({ name: 'NotAllowedError' }) : undefined,
    );
    master.setWorldMuted(true);
    master.setVolume(0);
    radio.setVolume(0);
    radio.tuneIn(null);
    master.setMuted(false);
    master.setWorldMuted(false);
    master.setVolume(1);
    expect(audio.created).toHaveLength(0);
    radio.setVolume(0.6);
    await Promise.resolve();
    expect(radio.getState()).toMatchObject({ on: true, power: false, status: 'off', error: null });
    blocked = false;
    radio.autoStart();
    expect(audio.created[0]!.playCalls).toEqual([stations[0]!.url, stations[0]!.url]);
    radio.dispose();
  });

  test('a manual station choice acts immediately and supersedes a waiting start', () => {
    const { master, radio, audio } = muted();
    radio.tuneIn(null);
    radio.nextStation();
    const el = audio.created[0]!;
    expect(el.muted).toBe(true);
    expect(el.playCalls).toEqual([stations[1]!.url]);
    master.setMuted(false);
    expect(el.muted).toBe(false);
    expect(el.playCalls).toHaveLength(1);
    radio.dispose();
  });

  test('a connection failure during mute delays the automatic fallback', () => {
    const { master, radio, audio } = muted();
    master.setMuted(false);
    radio.tuneIn(null);
    const el = audio.created[0]!;
    master.setMuted(true);
    el.emit('error');
    el.emit('waiting');
    el.emit('playing');
    expect(el.playCalls).toHaveLength(1);
    master.setMuted(false);
    expect(el.playCalls).toEqual([stations[0]!.url, stations[0]!.fallbackUrl]);
    radio.dispose();
  });
});

describe('car radio memory', () => {
  test('every car keeps its own choice between visits', () => {
    const storage = memoryStorage();
    const memory = createCarRadioMemory(storage);
    expect(memory.empty).toBe(true);
    memory.set('start', { on: false, stationId: 'hit-fm' });
    memory.set('parked:10,20', { on: true, stationId: 'kiss-fm' });
    const later = createCarRadioMemory(storage);
    expect(later.get('start')).toEqual({ on: false, stationId: 'hit-fm' });
    expect(later.get('parked:10,20')).toEqual({ on: true, stationId: 'kiss-fm' });
    expect(later.get('other')).toBeNull();
  });

  test('broken storage is an empty memory', () => {
    const storage = memoryStorage();
    storage.setItem(CAR_RADIO_STORAGE_KEY, '{"a":{"on":1},"b":null,"c":{"on":true}}');
    expect(createCarRadioMemory(storage).empty).toBe(true);
  });
});
