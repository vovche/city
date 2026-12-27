// Long loops share the game's gesture, mute, ducking and sample cache.
import type { AudioEngine } from './engine';
import type { Voice } from './synth';

// Each MP3 contains a copy of the opposite edge on either side of the loop.
// Keep the codec's start and end padding outside the exact period.
const LEAD_S = 0.25;
const TRACKS = {
  rain: { file: 'rain', periodS: 21, gain: 0.17 },
  snow: { file: 'snow', periodS: 18, gain: 0.055 },
  'nature-stream': { file: 'river', periodS: 16, gain: 0.055 },
  'nature-frogs': { file: 'frogs', periodS: 31, gain: 0.15 },
  'cathedral-interior': { file: 'cathedral', periodS: 27, gain: 0.11 },
} as const;
const FADE_S = 0.16;
const TAIL_S = FADE_S * 6;
/** If the game stops ticking, the audio clock still fades and retires the source. */
const IDLE_S = 1.1;
const REFRESH_S = 0.25;
const OPEN_HZ = 16000;

export type AmbienceOutput = Pick<AudioEngine, 'sample' | 'play' | 'muted' | 'volume'>;

/** Keep background sound steady across a slow frame. Return the time to stop its sources. */
export function holdAmbience(volume: AudioParam, gain: number, now: number): number {
  volume.cancelScheduledValues(now);
  volume.setTargetAtTime(gain, now, FADE_S);
  if (gain > 0) volume.setTargetAtTime(0, now + IDLE_S, FADE_S);
  return now + (gain > 0 ? IDLE_S : 0) + TAIL_S;
}

function start({ ctx, out, t }: Voice, buffer: AudioBuffer, periodS: number, cutoff: number) {
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.loopStart = LEAD_S;
  source.loopEnd = LEAD_S + periodS;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  filter.Q.value = -3;
  const level = ctx.createGain();
  level.gain.value = 0;
  source.connect(filter).connect(level).connect(out);
  source.start(t, LEAD_S + Math.random() * periodS);
  let stop = Infinity;
  let refresh = 0;
  let previous = 0;
  return (gain: number, hz: number) => {
    const now = ctx.currentTime;
    if (now >= stop || ctx.state === 'closed') return false;
    if (now < refresh && gain === previous && hz === cutoff) return true;
    refresh = now + REFRESH_S;
    previous = gain;
    if (gain > 0 && hz !== cutoff) filter.frequency.setTargetAtTime(hz, now, FADE_S);
    cutoff = hz;
    stop = holdAmbience(level.gain, gain, now);
    source.stop(stop);
    return gain > 0;
  };
}

/** A late download can only start on a fresh, audible update. Zero fades the loop out. */
export function createAmbience(audio: AmbienceOutput, sound: keyof typeof TRACKS) {
  const { file, periodS, gain } = TRACKS[sound];
  const path = `/assets/effects/${file}.mp3`;
  let live: ReturnType<typeof start> | undefined;
  return (level: number, cutoff = OPEN_HZ): void => {
    if (audio.muted || audio.volume === 0) level = 0;
    if (live?.(level, cutoff)) return;
    live = undefined;
    if (level <= 0) return;
    const buffer = audio.sample(path);
    if (!buffer || buffer.duration < LEAD_S + periodS) return;
    audio.play({ sound, gain }, v => {
      live = start(v, buffer, periodS, cutoff);
      live(level, cutoff);
    });
  };
}
