// The summer voices, all synthesised. Each call draws `seconds` of one layer into a voice; the
// next call continues it, so a layer is a chain of short pieces.
import { noiseBurst, tone, type Voice } from '../audio/synth';
import type { NatureLayer } from './mix';

type Random = () => number;

const between = (random: Random, from: number, to: number): number => from + random() * (to - from);

/** A bed of filtered noise that fades over its neighbours, so the chain has no seams. */
function bed(v: Voice, seconds: number, type: BiquadFilterType, hz: number, gain: number): void {
  const fade = seconds * 0.3;
  const source = v.ctx.createBufferSource();
  const filter = v.ctx.createBiquadFilter();
  const amp = v.ctx.createGain();
  source.buffer = v.noise;
  source.loop = true;
  filter.type = type;
  filter.frequency.value = hz;
  filter.Q.value = 0.7;
  amp.gain.setValueAtTime(0, v.t);
  amp.gain.linearRampToValueAtTime(gain, v.t + fade);
  amp.gain.setValueAtTime(gain, v.t + seconds);
  amp.gain.linearRampToValueAtTime(0, v.t + seconds + fade);
  source.connect(filter).connect(amp).connect(v.out);
  source.start(v.t, Math.random());
  source.stop(v.t + seconds + fade + 0.02);
}

/** Short pulses of one pitch: a frog's croak, a cricket's chirp. One oscillator for all. */
function pulses(
  v: Voice,
  o: { type: OscillatorType; hz: number; at: number; count: number; every: number; gain: number },
): void {
  const osc = v.ctx.createOscillator();
  const amp = v.ctx.createGain();
  const start = v.t + o.at;
  osc.type = o.type;
  osc.frequency.value = o.hz;
  amp.gain.setValueAtTime(0, start);
  for (let i = 0; i < o.count; i++) {
    const t = start + i * o.every;
    amp.gain.linearRampToValueAtTime(o.gain, t + o.every * 0.25);
    amp.gain.linearRampToValueAtTime(0, t + o.every * 0.8);
  }
  osc.connect(amp).connect(v.out);
  osc.start(start);
  osc.stop(start + o.count * o.every + 0.02);
}

/** A choir of marsh frogs: rattling croaks of several animals, near and far. */
function frogs(v: Voice, seconds: number, random: Random): void {
  const formant = v.ctx.createBiquadFilter();
  formant.type = 'bandpass';
  formant.frequency.value = 1100;
  formant.Q.value = 1.2;
  formant.connect(v.out);
  const pond = { ...v, out: formant };
  const croaks = Math.round(seconds * between(random, 1.5, 3));
  for (let c = 0; c < croaks; c++) {
    const hz = between(random, 280, 620);
    const count = Math.floor(between(random, 5, 16));
    const every = between(random, 0.022, 0.04);
    const gain = between(random, 0.05, 0.22);
    const at = random() * seconds;
    pulses(pond, { type: 'sawtooth', hz, at, count, every, gain });
    // «Квак-квак»: some answer themselves.
    if (random() < 0.4)
      pulses(pond, { type: 'sawtooth', hz: hz * 1.08, at: at + 0.55, count, every, gain });
  }
}

/** Three crickets, each with its own pitch, chirping steadily. */
function crickets(v: Voice, seconds: number, random: Random): void {
  for (const [hz, period] of [
    [4200, 0.5],
    [4650, 0.67],
    [3900, 1],
  ] as const) {
    const gain = hz === 4200 ? 0.04 : 0.022;
    for (let at = random() * period; at < seconds; at += period)
      pulses(v, { type: 'sine', hz, at, count: 4, every: 0.03, gain });
  }
}

/** A nightingale's song: a phrase of repeated whistles, trills and clicks, then a pause. */
function nightingales(v: Voice, seconds: number, random: Random): void {
  let at = random() * 0.3;
  while (at < seconds - 0.6) {
    const kind = Math.floor(random() * 3);
    const hz = between(random, 1800, 3800);
    if (kind === 0) {
      // Rising whistles: «тьох-тьох-тьох».
      const count = 3 + Math.floor(random() * 3);
      for (let i = 0; i < count; i++)
        tone(v, { fromHz: hz, toHz: hz * 1.35, seconds: 0.11, gain: 0.09, at: at + i * 0.17 });
      at += count * 0.17;
    } else if (kind === 1) {
      const count = 8 + Math.floor(random() * 8);
      for (let i = 0; i < count; i++) {
        const note = i % 2 ? hz * 1.25 : hz;
        tone(v, { fromHz: note, toHz: note * 0.9, seconds: 0.045, gain: 0.07, at: at + i * 0.055 });
      }
      at += count * 0.055;
    } else {
      tone(v, { fromHz: hz * 1.4, toHz: hz * 0.7, seconds: 0.3, gain: 0.08, at });
      for (let i = 0; i < 3; i++)
        noiseBurst(v, {
          filter: 'bandpass',
          fromHz: 3500,
          toHz: 2500,
          q: 6,
          seconds: 0.03,
          gain: 0.2,
          at: at + 0.33 + i * 0.07,
        });
      at += 0.55;
    }
    at += between(random, 0.15, 0.9);
  }
}

/** A small river: a soft murmur and the plops and gurgles of water on the bank. */
function stream(v: Voice, seconds: number, random: Random): void {
  bed(v, seconds, 'bandpass', 500, 0.05);
  const gurgles = Math.round(seconds * 7);
  for (let i = 0; i < gurgles; i++) {
    const hz = between(random, 300, 900);
    const at = random() * seconds;
    tone(v, { fromHz: hz, toHz: hz * 1.7, seconds: 0.07, gain: between(random, 0.005, 0.03), at });
  }
}

/** Leaves in a light wind. */
function rustle(v: Voice, seconds: number, random: Random): void {
  bed(v, seconds, 'bandpass', between(random, 2500, 4200), between(random, 0.012, 0.035));
}

export const NATURE_VOICES: Readonly<
  Record<NatureLayer, (v: Voice, seconds: number, random: Random) => void>
> = { stream, frogs, rustle, crickets, nightingales };
