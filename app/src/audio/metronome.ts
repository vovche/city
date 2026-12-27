import type { AudioEngine } from './engine';
import { noiseBurst, tone, type Voice } from './synth';

const BEAT_MS = 1000;
export const METRONOME_AHEAD_MS = 450;
const LATE_MS = 250;
const GAIN = 0.38;
const RETURN_PITCH = 1.025;

/** A wooden metronome. The spring and the case resonate briefly after contact. */
function click(voice: Voice, pitch: number) {
  noiseBurst(voice, {
    filter: 'bandpass',
    fromHz: 3300,
    toHz: 1450,
    q: 1.1,
    seconds: 0.064,
    gain: 0.93,
  });
  tone(voice, { fromHz: 1203 * pitch, toHz: 1182 * pitch, seconds: 0.12, gain: 0.17 });
  tone(voice, { fromHz: 1792 * pitch, toHz: 1782 * pitch, seconds: 0.032, gain: 0.36 });
  tone(voice, { fromHz: 776 * pitch, toHz: 766 * pitch, seconds: 0.098, gain: 0.25 });
  noiseBurst(voice, {
    filter: 'bandpass',
    fromHz: 4500,
    toHz: 2500,
    q: 1.9,
    seconds: 0.068,
    gain: 0.54,
    at: 0.008,
  });
  noiseBurst(voice, {
    filter: 'bandpass',
    fromHz: 1240,
    toHz: 925,
    q: 3.2,
    seconds: 0.46,
    gain: 0.38,
    at: 0.018,
  });
}

/** Schedule only the next audible beat on the audio clock. Never replay missed beats. */
export function createMetronome(audio: Pick<AudioEngine, 'play' | 'muted' | 'volume'>) {
  let lastMs = -Infinity;
  return (nowMs: number, endMs: number) => {
    if (audio.muted || audio.volume === 0) return;
    const beatMs = Math.floor((nowMs + METRONOME_AHEAD_MS) / BEAT_MS) * BEAT_MS;
    if (beatMs <= lastMs || beatMs >= endMs || nowMs - beatMs > LATE_MS) return;
    lastMs = beatMs;
    audio.play({ sound: 'metronome', gain: GAIN, foreground: true }, v => {
      const pitch = (beatMs / BEAT_MS) % 2 ? RETURN_PITCH : 1;
      click({ ...v, t: v.t + Math.max(0, beatMs - nowMs) / 1000 }, pitch);
    });
  };
}
