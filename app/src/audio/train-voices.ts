// The voices of the railway, all synthesised: wheels over the rail joints, the crossing bell and
// the horn. The two long ones are short loops made once in memory; no recording is involved.
import { holdAmbience } from './ambience';
import type { AudioEngine } from './engine';
import type { Voice } from './synth';
import type { TrainMix } from './train-mix';

const RATE = 22050;
const TURN = 2 * Math.PI;

/** The loop is made for this speed; a slower train plays it slower, m/s. */
export const ROLL_MPS = 14;
/** One knock pattern per rail length; a carriage is as long, so the pattern repeats with it. */
const RAIL_M = 25;
const JOINTS = 4;
/** Where the axles of two neighbouring bogies meet a joint, m along the train. */
const AXLES_M = [0, 1.9, 7.4, 9.3];
const DIESEL_HZ = 37;
const DIESEL_TURNS = 74;

function noiseSource(): () => number {
  let seed = 62891;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return seed / 2 ** 31;
  };
}

function scaled(data: Float32Array<ArrayBuffer>, peak: number): Float32Array<ArrayBuffer> {
  let top = 0;
  for (const v of data) top = Math.max(top, Math.abs(v));
  return data.map(v => (v * peak) / top);
}

/** Rumble and the double knocks at the joints. The ends meet without a click. */
export function rollingSamples(): Float32Array<ArrayBuffer> {
  const seconds = (RAIL_M * JOINTS) / ROLL_MPS;
  const n = Math.round(seconds * RATE);
  const data = new Float32Array(n);
  const noise = noiseSource();
  // The noise runs past the end and that part is blended into the beginning.
  const blend = Math.round(0.25 * RATE);
  let low = 0;
  let lower = 0;
  let hiss = 0;
  for (let i = 0; i < n + blend; i++) {
    const white = noise();
    low += 0.045 * (white - low);
    lower += 0.045 * (low - lower);
    hiss += 0.25 * (white - hiss);
    const v = lower * 2.6 + (hiss - low) * 0.09;
    if (i < n) data[i] = v * Math.sqrt(Math.min(1, i / blend));
    else data[i - n]! += v * Math.sqrt(1 - (i - n) / blend);
  }
  const knockLength = Math.round(0.16 * RATE);
  for (let joint = 0; joint < JOINTS; joint++) {
    for (const axle of AXLES_M) {
      const at = Math.round(((joint * RAIL_M + axle) / ROLL_MPS) * RATE);
      const strength = 0.5 + 0.1 * noise();
      let dull = 0;
      for (let k = 0; k < knockLength; k++) {
        const t = k / RATE;
        dull += 0.3 * (noise() - dull);
        const attack = Math.min(1, t / 0.003);
        const body = Math.sin(TURN * 92 * t) * Math.exp(-t / 0.04);
        data[(at + k) % n]! += strength * attack * (body + 0.9 * dull * Math.exp(-t / 0.018));
      }
    }
  }
  return scaled(data, 0.9);
}

/** The low hum of the diesel: it goes on while the train stands. */
export function dieselSamples(): Float32Array<ArrayBuffer> {
  const n = Math.round((DIESEL_TURNS / DIESEL_HZ) * RATE);
  return Float32Array.from({ length: n }, (_, i) => {
    const a = (TURN * DIESEL_TURNS * i) / n;
    return 0.09 * Math.sin(a) + 0.07 * Math.sin(2 * a) + 0.04 * Math.sin(3 * a + 1);
  });
}

const STRIKES_PER_S = 2.2;
const STRIKES = 4;
/** Partials of a small bell: ratio to the note, level, decay time in s. */
const PARTIALS = [
  [1, 1, 0.3],
  [2.76, 0.5, 0.16],
  [5.4, 0.2, 0.06],
] as const;
const BELL_HZ = 1130;

/** An electric bell: even strokes whose tails run into the next ones. */
export function bellSamples(): Float32Array<ArrayBuffer> {
  const n = Math.round((STRIKES / STRIKES_PER_S) * RATE);
  const stroke = new Float32Array(n);
  for (const [ratio, level, decay] of PARTIALS) {
    const end = Math.min(n, Math.round(7 * decay * RATE));
    for (let k = 0; k < end; k++) {
      const t = k / RATE;
      const attack = Math.min(1, t / 0.002);
      stroke[k]! += level * attack * Math.sin(TURN * BELL_HZ * ratio * t) * Math.exp(-t / decay);
    }
  }
  const data = new Float32Array(n);
  for (let strike = 0; strike < STRIKES; strike++) {
    const at = Math.round((strike * n) / STRIKES);
    const strength = strike % 2 ? 0.8 : 1;
    for (let k = 0; k < n; k++) data[(at + k) % n]! += strength * stroke[k]!;
  }
  return scaled(data, 0.8);
}

type Output = Pick<AudioEngine, 'play' | 'muted' | 'volume' | 'running'>;
const FOLLOW_S = 0.09;

function path({ ctx, out }: Voice, mix: TrainMix) {
  const air = ctx.createBiquadFilter();
  air.type = 'lowpass';
  air.frequency.value = mix.lowpassHz;
  air.Q.value = -3;
  const pan = ctx.createStereoPanner();
  pan.pan.value = mix.pan;
  air.connect(pan).connect(out);
  return { air, pan };
}

function startLoop(voice: Voice, buffer: AudioBuffer, first: TrainMix, rate: number) {
  const { ctx, t } = voice;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.playbackRate.value = rate;
  const { air, pan } = path(voice, first);
  const level = ctx.createGain();
  level.gain.value = 0;
  source.connect(level).connect(air);
  source.start(t);
  let stop = Infinity;
  return (mix: TrainMix | null, speed: number): boolean => {
    const now = ctx.currentTime;
    if (now >= stop || ctx.state === 'closed') return false;
    // The audio clock fades the loop out by itself when the game stops calling.
    stop = holdAmbience(level.gain, mix?.gain ?? 0, now);
    source.stop(stop);
    if (!mix) return false;
    air.frequency.setTargetAtTime(mix.lowpassHz, now, FOLLOW_S);
    pan.pan.setTargetAtTime(mix.pan, now, FOLLOW_S);
    source.playbackRate.setTargetAtTime(speed, now, FOLLOW_S);
    return true;
  };
}

/** One looping voice that follows its source; null fades it out. */
export type FollowingLoop = (mix: TrainMix | null, rate?: number) => void;

function loopMaker(
  audio: Output,
  sound: string,
  gain: number,
  samples: () => Float32Array<ArrayBuffer>,
) {
  let buffer: AudioBuffer | undefined;
  return (): FollowingLoop => {
    let live: ReturnType<typeof startLoop> | undefined;
    return (mix, rate = 1) => {
      if (audio.muted || audio.volume === 0) mix = null;
      if (live?.(mix, rate)) return;
      live = undefined;
      // Before the first gesture there is nothing to play on.
      if (!mix || !audio.running) return;
      const first = mix;
      audio.play({ sound, gain }, voice => {
        if (!buffer) {
          const data = samples();
          buffer = voice.ctx.createBuffer(1, data.length, RATE);
          buffer.copyToChannel(data, 0);
        }
        live = startLoop(voice, buffer, first, rate);
        live(first, rate);
      });
    };
  };
}

export const rollingLoops = (audio: Output) => loopMaker(audio, 'train', 0.51, rollingSamples);
export const dieselLoops = (audio: Output) => loopMaker(audio, 'train-diesel', 0.52, dieselSamples);
export const bellLoops = (audio: Output) => loopMaker(audio, 'crossing-bell', 0.5, bellSamples);

const HORN_S = 1.5;
const HORN_NOTES = [311, 370];

/** One long two-note call that swells and dies away. */
export function playHorn(audio: Output, mix: TrainMix): void {
  audio.play({ sound: 'train-horn', gain: mix.gain * 0.5 }, voice => {
    const { ctx, t } = voice;
    const { air } = path(voice, { ...mix, lowpassHz: Math.min(mix.lowpassHz, 2400) });
    const level = ctx.createGain();
    level.gain.setValueAtTime(0, t);
    level.gain.linearRampToValueAtTime(0.3, t + 0.12);
    level.gain.setValueAtTime(0.3, t + HORN_S - 0.35);
    level.gain.linearRampToValueAtTime(0, t + HORN_S);
    level.connect(air);
    for (const hz of HORN_NOTES) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(hz * 0.97, t);
      osc.frequency.linearRampToValueAtTime(hz, t + 0.15);
      osc.connect(level);
      osc.start(t);
      osc.stop(t + HORN_S + 0.02);
    }
  });
}
