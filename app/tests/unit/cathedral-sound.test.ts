import { expect, test } from 'bun:test';
import { placement as belfry } from '../../../world/map/assets/churches/vvedenska/asset.json';
import type { Session } from '../../src/app/session';
import { BELL_TOWER, bellMix, createPealClock } from '../../src/site/cathedral/belfry';
import { createCathedralSound } from '../../src/site/cathedral/sound';
import { output } from './audio-output';

const NOON = Date.parse('2026-07-15T09:00:00Z');

function fixture() {
  const device = output();
  const cathedral = {};
  const current = { ...BELL_TOWER, y: 0 };
  let dispose = () => {};
  const scene = { activeCamera: { getWorldMatrix: () => ({ m: [1, 0, 0] }) } };
  const session = {
    audio: device.audio,
    params: { mode: 'drive', time: 'night', timeChoice: 'auto', date: '01-15' },
    current,
    scene,
    walk: true,
    cathedral,
    site: null as object | null,
    onDispose(fn: () => void) {
      dispose = fn;
    },
  };
  const { update, silence } = createCathedralSound(session as unknown as Session);
  const tick = (ms: number) => {
    device.ctx.currentTime = ms / 1000;
    update(NOON + ms);
  };
  return { ...device, current, session, cathedral, tick, update, silence, dispose };
}

test('Kyiv wall clock follows both changes of UTC offset independently of the game date', () => {
  const clock = createPealClock();
  for (const [date, offset] of [
    ['2026-03-28', 2],
    ['2026-03-29', 3],
    ['2026-10-24', 3],
    ['2026-10-25', 2],
  ] as const) {
    for (let h = 0; h < 24; h++) {
      const startMs = Date.parse(date + 'T00:00:00Z') + (h - offset) * 3600000;
      const count = h === 8 ? 8 : h === 12 ? 12 : h === 18 ? 6 : 0;
      expect(clock(startMs)).toEqual(count ? { startMs, count } : null);
      expect(clock(startMs + 51000)).toBeNull();
    }
  }
});

test('each Kyiv day has 8, 12 and 6 strikes, independent of frame count and game lighting', () => {
  const { update, sounds, loads, session } = fixture();
  update(NOON - 12000);
  expect(loads).toHaveLength(0);
  for (const [hour, count] of [
    [8, 8],
    [12, 12],
    [18, 6],
    [32, 8],
  ] as const) {
    const start = NOON + (hour - 12) * 3600000;
    const previous = sounds.length;
    update(start - 1000);
    expect(loads.at(-1)).toEndWith('/belfry.mp3');
    update(start - 1);
    expect(sounds).toHaveLength(previous);
    for (let ms = 0; ms < 50000; ms += 100) {
      session.params.time = ms % 200 === 0 ? 'night' : 'day';
      update(start + ms);
      expect(sounds).toHaveLength(previous + Math.min(count, Math.floor(ms / 3000) + 1));
    }
  }
  expect(new Set(sounds)).toEqual(new Set(['cathedral-bell']));
});

test('the entire two-kilometre circle is centred on the mapped church-belfry', () => {
  expect(bellMix(belfry, 'open')!.delayS).toBe(0);
  const edge = bellMix({ x: belfry.x - 2000, z: belfry.z }, 'open')!;
  for (let bearing = 0; bearing < 360; bearing++) {
    const angle = (bearing * Math.PI) / 180;
    const at = (m: number) => ({
      x: belfry.x + m * Math.cos(angle),
      z: belfry.z + m * Math.sin(angle),
    });
    const cameraAt = (m: number) => {
      const { x, z } = at(m);
      return { x: Math.fround(x), z: Math.fround(z) };
    };
    expect(bellMix(at(2000), 'open')?.gain).toBeCloseTo(edge.gain, 10);
    expect(bellMix(cameraAt(2000), 'open')?.gain).toBeCloseTo(edge.gain, 6);
    expect(bellMix(at(2000.001), 'open')).toBeNull();
    expect(bellMix(cameraAt(2000.001), 'open')).toBeNull();
  }
});

test('each half-kilometre reduces the bell by the same number of decibels', () => {
  const gain = (m: number) => bellMix({ x: belfry.x, z: belfry.z + m }, 'open')!.gain;
  const ratio = gain(500) / gain(0);
  expect(ratio).toBeLessThan(1);
  for (const m of [1000, 1500, 2000]) {
    expect(gain(m) / gain(m - 500)).toBeCloseTo(ratio, 6);
  }
  expect(gain(2000) / gain(0)).toBeGreaterThan(0.1);
  expect(gain(2000) / gain(0)).toBeLessThan(0.2);
});

test('the sound takes time to travel, pans towards the belfry and reaches exactly two kilometres', () => {
  const at = (metres: number) => ({ x: BELL_TOWER.x - metres, z: BELL_TOWER.z });
  const right = [1, 0, 0];
  const near = bellMix(at(100), 'open', right)!;
  const far = bellMix(at(2000), 'open', right)!;
  expect(near.pan).toBeGreaterThan(0);
  expect(bellMix(at(-100), 'open', right)!.pan).toBeCloseTo(-near.pan);
  expect(far.delayS).toBeCloseTo(2000 / 343);
  expect(far.gain).toBeGreaterThan(0);
  expect(far.gain).toBeLessThan(near.gain);
  expect(far.lowpassHz).toBeLessThan(near.lowpassHz);
  for (const enclosure of ['car', 'indoor', 'helicopter'] as const) {
    const inside = bellMix(at(100), enclosure, right)!;
    expect(inside.gain).toBeLessThan(near.gain);
    expect(inside.lowpassHz).toBeLessThan(near.lowpassHz);
  }
  expect(bellMix(at(2000.1), 'open', right)).toBeNull();
});

test('distant strikes follow the listener and fade when leaving the radius, even mid-toll', () => {
  const { current, tick, sources, sounds, loads, gains, ctx } = fixture();
  current.x -= 2001;
  tick(0);
  expect(loads).toHaveLength(0);
  current.x += 1;
  tick(5800);
  expect(sounds).toHaveLength(0);
  tick(5840);
  expect(sounds).toEqual(['cathedral-bell']);
  current.x += 100;
  tick(6000);
  expect(gains[0]!.value).toBeGreaterThan(1);
  current.x -= 101;
  tick(6100);
  expect(gains[0]!.value).toBe(0);
  expect(sources[0]!.stopAt).toBeLessThan(ctx.currentTime + 0.5);
  current.x += 1;
  tick(6200);
  expect(sounds).toHaveLength(1);
  tick(38850);
  expect(sounds).toHaveLength(2);
});

test('one ringing tail changes volume as the listener moves away and back', () => {
  const { tick, current, gains, sounds } = fixture();
  tick(0);
  current.z += 800;
  tick(100);
  expect(gains[0]!.value).toBeCloseTo(0.5);
  current.z += 800;
  tick(200);
  expect(gains[0]!.value).toBeCloseTo(0.25);
  current.z = belfry.z;
  tick(300);
  expect(gains[0]!.value).toBeCloseTo(1);
  expect(sounds).toEqual(['cathedral-bell']);
});

test('a delayed decode, mute or late frame never plays missed strikes in a burst', () => {
  const { ready, tick, audio, sounds, dispose, sources, ctx } = fixture();
  ready(false);
  tick(0);
  ready(true);
  tick(2100);
  expect(sounds).toHaveLength(0);
  tick(3200);
  audio.muted = true;
  tick(6000);
  audio.muted = false;
  tick(8100);
  tick(27020);
  tick(27040);
  expect(sounds).toHaveLength(2);
  dispose();
  expect(sources[1]!.stopAt).toBeLessThan(ctx.currentTime + 0.5);
  expect(sources[1]!.stopAt).toBeGreaterThan(ctx.currentTime);
});

test('hiding the tab fades the nave and the bell, then resumes only the remaining strikes', () => {
  const { session, cathedral, tick, current, silence, sounds, sources, ctx } = fixture();
  session.site = cathedral;
  tick(0);
  current.z += 0.6;
  tick(200);
  expect(sounds).toEqual(['cathedral-interior', 'cathedral-bell', 'cathedral-step']);
  silence();
  expect(
    sources.every(src => src.stopAt > ctx.currentTime && src.stopAt < ctx.currentTime + 1),
  ).toBeTrue();
  tick(500);
  expect(sounds.filter(name => name === 'cathedral-bell')).toHaveLength(1);
  tick(30050);
  expect(sounds.filter(name => name === 'cathedral-bell')).toHaveLength(2);
});

test('a car or flying camera can hear the bell when the parked walker is far away', () => {
  const { session, tick, sounds, current } = fixture();
  current.z += 3000;
  const drive = { pose: () => ({ ...BELL_TOWER, y: 1 }) };
  Object.assign(session, { driveActive: true, drive });
  tick(0);
  expect(sounds).toHaveLength(1);
  Object.assign(session, { driveActive: false, walk: false });
  Object.assign(session.scene.activeCamera, { globalPosition: { ...BELL_TOWER, y: 60 } });
  tick(3000);
  expect(sounds).toHaveLength(2);
  session.params.mode = 'build';
  tick(6000);
  expect(sounds).toHaveLength(2);
});

test('the nave stays quiet until entry and only real travel produces stone footsteps', () => {
  const { session, cathedral, current, tick, sounds, sources, loads, audio, ctx } = fixture();
  session.site = {};
  tick(60000);
  expect(loads).toHaveLength(0);
  session.site = cathedral;
  tick(61000);
  tick(62000);
  current.x += 12;
  tick(62100);
  expect(sounds).toEqual(['cathedral-interior']);
  expect(sources[0]!.loop).toBeTrue();
  expect(sources[0]!.loopEnd - sources[0]!.loopStart).toBe(27);
  for (let i = 1; i <= 16; i++) {
    current.x += 0.25;
    tick(62100 + i * 100);
  }
  expect(sounds.slice(1)).toEqual(Array(4).fill('cathedral-step'));
  expect(sources.slice(1).map(s => s.offset)).toEqual([0, 1.5, 3, 4.5]);
  expect(sources.slice(1).every(s => s.length === 1.5)).toBeTrue();
  session.site = null;
  tick(63800);
  expect(sources[0]!.stopAt).toBeLessThan(ctx.currentTime + 1);
  session.site = cathedral;
  audio.volume = 0;
  tick(64000);
  expect(sounds).toHaveLength(5);
  audio.volume = 1;
  tick(64100);
  expect(sounds.at(-1)).toBe('cathedral-interior');
});
