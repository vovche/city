import { expect, test } from 'bun:test';
import { createRemembrance } from '../../src/app/remembrance';
import { createAudioEngine } from '../../src/audio/engine';
import { METRONOME_AHEAD_MS } from '../../src/audio/metronome';
import { remembranceStart } from '../../src/calendar/remembrance';

const NINE = Date.parse('2026-07-15T06:00:00Z');

function fixture() {
  const seconds: number[] = [];
  const beats: number[] = [];
  const writes: string[] = [];
  let shown = 0;
  let removed = 0;
  let now = 0;
  const audio = createAudioEngine({
    audioContext: null,
    gestureTarget: null,
    search: '',
    storage: { getItem: () => null, setItem: key => void writes.push(key) },
    now: () => now,
  });
  const event = createRemembrance(audio, () => {
    shown++;
    return { setSeconds: left => seconds.push(left), dispose: () => removed++ };
  });
  const played = audio.debug().played;
  const step = (offset: number) => {
    now = NINE + offset;
    const prev = played.at(-1);
    const held = event.update(now);
    if (played.at(-1) !== prev && played.at(-1)?.sound === 'metronome') beats.push(offset);
    return held;
  };
  return { audio, beats, step, seconds, writes, event, panels: () => ({ shown, removed }) };
}

test('the one-minute interval follows Kyiv across both clock changes', () => {
  for (const date of ['2026-03-28T07', '2026-03-29T06', '2026-10-24T06', '2026-10-25T07']) {
    const start = Date.parse(date + ':00:00Z');
    expect(remembranceStart(start - 1)).toBeNull();
    expect(remembranceStart(start)).toBe(start);
    expect(remembranceStart(start + 59999)).toBe(start);
    expect(remembranceStart(start + 60000)).toBeNull();
    expect(remembranceStart(start + 3600000)).toBeNull();
    expect(remembranceStart(start + 12 * 3600000)).toBeNull();
  }
});

test('a full minute has 60 evenly scheduled beats and no beat at 09:01', () => {
  const { step, audio, seconds, beats, panels, writes } = fixture();
  expect(step(-800)).toBeFalse();
  expect(beats).toHaveLength(0);
  expect(step(-300)).toBeFalse();
  expect(audio.worldMuted).toBeFalse();
  expect(seconds).toEqual([]);
  expect(beats).toEqual([-300]);
  for (let ms = 0; ms < 60000; ms += 23) {
    step(ms);
    step(ms);
  }
  expect(audio.worldMuted).toBeTrue();
  expect(audio.muted).toBeFalse();
  expect(audio.play({ sound: 'horn' })).toBeFalse();
  expect(step(60000)).toBeFalse();
  expect(audio.worldMuted).toBeFalse();
  expect(audio.play({ sound: 'horn' })).toBeTrue();
  expect(panels()).toEqual({ shown: 1, removed: 1 });
  expect(seconds).toEqual(Array.from({ length: 60 }, (_, i) => 60 - i));
  expect(beats).toHaveLength(60);
  for (const [i, ms] of beats.entries()) {
    expect(ms).toBeGreaterThanOrEqual(i * 1000 - METRONOME_AHEAD_MS);
    expect(ms).toBeLessThanOrEqual(i * 1000);
  }
  expect(writes).toHaveLength(0);
  expect(step(86400000)).toBeTrue();
  expect(beats).toHaveLength(61);
});

test('a late entry, tab suspension and disposal neither replay missed beats nor leave silence on', () => {
  const { step, seconds, beats, event, audio, panels } = fixture();
  expect(step(31500)).toBeTrue();
  expect(seconds).toEqual([29]);
  expect(beats).toEqual([]);
  step(32010);
  step(58100);
  expect(beats).toEqual([32010, 58100]);
  event.dispose();
  event.dispose();
  expect(audio.worldMuted).toBeFalse();
  expect(panels()).toEqual({ shown: 1, removed: 1 });
});

test('the minute runs even when muted, and respects player volume changes throughout', () => {
  const { step, audio, beats, writes } = fixture();
  audio.setMuted(true);
  expect(step(0)).toBeTrue();
  expect(audio.worldMuted).toBeTrue();
  audio.setVolume(0);
  audio.setMuted(false);
  step(1000);
  expect(beats).toHaveLength(0);
  audio.setVolume(0.25);
  step(2000);
  expect(beats).toEqual([2000]);
  audio.setMuted(true);
  const count = writes.length;
  expect(step(60000)).toBeFalse();
  expect(writes).toHaveLength(count);
  expect(audio.volume).toBe(0.25);
  expect(audio.muted).toBeTrue();
});
