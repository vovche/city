import { expect, test } from 'bun:test';
import type { Session } from '../../src/app/session';
import { streetLayers } from '../../src/audio/street';
import { createNatureSound } from '../../src/nature/sound';
import { seasonNow } from '../../src/season/state';
import { createPrecipitationSound } from '../../src/weather/precipitation-sound';
import { output } from './audio-output';

test('the background city wash survives a slow frame without restarting', () => {
  const { audio, sources, ctx, sounds } = output();
  const { city } = streetLayers(audio);
  for (const time of [0, 0.28, 0.85, 1.4]) {
    ctx.currentTime = time;
    city({ hz: 880, level: 0.06, hiss: 0.02, pan: 0 });
    expect(sources.every(src => src.stopAt > time + 0.6)).toBeTrue();
  }
  expect(sounds).toEqual(['city-ambience']);
  expect(sources).toHaveLength(2);
});

test('weather runs one continuous loop, even across slow frames, and fades into snow', () => {
  const { audio, ctx, sources, sounds, gains, cuts, loads } = output();
  const weather = createPrecipitationSound(audio);
  weather(null);
  expect(loads).toHaveLength(0);
  for (const time of [0, 0.02, 0.35, 0.7, 1.4, 1.8, 2.1, 2.6]) {
    ctx.currentTime = time;
    weather('rain');
  }
  expect(loads).toEqual(['/assets/effects/rain.mp3']);
  expect(sounds).toEqual(['rain']);
  const rain = sources[0]!;
  expect(rain.loop).toBeTrue();
  expect(rain.loopEnd - rain.loopStart).toBe(21);
  expect(rain.stopAt).toBeGreaterThan(ctx.currentTime + 1);
  const open = gains[0]!.value;
  weather('rain', true);
  expect(gains[0]!.value).toBeLessThan(open);
  expect(cuts[0]!.value).toBeLessThan(2000);
  weather('snow');
  expect(gains[0]!.value).toBe(0);
  expect(rain.stopAt).toBeGreaterThan(ctx.currentTime);
  expect(loads.at(-1)).toBe('/assets/effects/snow.mp3');
  expect(sounds).toEqual(['rain', 'snow']);
  expect(sources[1]!.loop).toBeTrue();
  weather(null);
  expect(gains[1]!.value).toBe(0);
  expect(sources[1]!.stopAt).toBeLessThan(ctx.currentTime + 1);
});

test('silent, loading and stale weather never start a late sound', () => {
  const { audio, ctx, sources, sounds, gains, loads, ready } = output();
  const weather = createPrecipitationSound(audio);
  audio.muted = true;
  weather('rain');
  audio.muted = false;
  audio.volume = 0;
  weather('rain');
  expect(loads).toHaveLength(0);
  audio.volume = 1;
  ready(false);
  weather('rain');
  ready(true);
  weather(null);
  expect(sounds).toHaveLength(0);
  weather('snow');
  ctx.currentTime = sources[0]!.stopAt + 1;
  weather('snow');
  expect(sounds).toEqual(['snow', 'snow']);
  audio.muted = true;
  weather('snow');
  expect(gains.at(-1)!.value).toBe(0);
});

test('a summer bank plays a real chorus and river once, fading with distance and shelter', () => {
  const saved = { ...seasonNow };
  try {
    Object.assign(seasonNow, { winter: false, choice: 'summer' });
    const { audio, ctx, sources, sounds, loads, cuts } = output();
    const current = { x: 100, y: 0, z: 0 };
    const s = {
      audio,
      current,
      walk: true,
      collision: {},
      params: { time: 'day', date: '07-01' },
      surfaceIndex: { heightAt: () => 0 },
      water: { surfaceAt: (x: number) => (x <= 0 ? 1 : null) },
      zp: { treesInBox: () => [] },
      onDispose() {},
      site: null,
    } as unknown as Session;
    const nature = createNatureSound(s);
    function step(seconds: number) {
      for (let i = 0; i < seconds * 10; i++) {
        ctx.currentTime += 0.1;
        nature.update(0.1);
      }
    }
    step(1);
    expect(loads).toEqual([]);
    current.x = 2;
    step(4);
    expect(loads.toSorted()).toEqual(['/assets/effects/frogs.mp3', '/assets/effects/river.mp3']);
    expect(sounds.filter(x => x === 'nature-frogs')).toHaveLength(1);
    expect(sources).toHaveLength(2);
    expect(sources.every(src => src.loop)).toBeTrue();
    // Real time runs ahead of simulation time when the renderer stalls.
    for (let i = 0; i < 8; i++) {
      ctx.currentTime += 0.6;
      nature.update(0.05);
      expect(sources).toHaveLength(2);
      expect(sources.every(src => src.stopAt > ctx.currentTime + 1)).toBeTrue();
    }
    s.site = {} as NonNullable<Session['site']>;
    step(1);
    expect(cuts.every(p => p.value < 1000)).toBeTrue();
    s.site = null;
    current.x = 33;
    step(2);
    expect(sources.filter(src => src.stopAt > ctx.currentTime)).toHaveLength(1);
    seasonNow.winter = true;
    step(2);
    expect(sources.every(src => src.stopAt < ctx.currentTime)).toBeTrue();
  } finally {
    Object.assign(seasonNow, saved);
  }
});
