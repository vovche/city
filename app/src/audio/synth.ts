// Tiny Web Audio building blocks shared by every procedural sound: a one-shot sine/triangle
// sweep and a filtered noise burst, each with a soft attack (no clicks) and an exponential tail.

/** Silence floor for exponential ramps (they cannot reach 0). */
const FLOOR = 0.0001;
/** Attack that avoids a click at the start of every sound, s. */
const ATTACK_S = 0.004;

/** What a sound renderer gets: the context, the shared noise and the voice's output node. */
export interface Voice {
  ctx: AudioContext;
  /** connect sources here; level and pan are already applied */
  out: AudioNode;
  noise: AudioBuffer;
  /** context time at which the sound starts, s */
  t: number;
}

export interface ToneOptions {
  type?: OscillatorType;
  fromHz: number;
  toHz: number;
  seconds: number;
  gain: number;
  /** start offset inside the voice, s */
  at?: number;
}

export interface NoiseOptions {
  filter: BiquadFilterType;
  fromHz: number;
  toHz: number;
  q?: number;
  seconds: number;
  gain: number;
  at?: number;
}

function envelope(amp: GainNode, t: number, seconds: number, gain: number): void {
  amp.gain.setValueAtTime(FLOOR, t);
  amp.gain.linearRampToValueAtTime(gain, t + Math.min(ATTACK_S, seconds / 2));
  amp.gain.exponentialRampToValueAtTime(FLOOR, t + seconds);
}

export function tone(v: Voice, o: ToneOptions): void {
  const osc = v.ctx.createOscillator();
  const amp = v.ctx.createGain();
  const t = v.t + (o.at ?? 0);
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.fromHz, t);
  osc.frequency.exponentialRampToValueAtTime(o.toHz, t + o.seconds);
  envelope(amp, t, o.seconds, o.gain);
  osc.connect(amp).connect(v.out);
  osc.start(t);
  osc.stop(t + o.seconds + 0.02);
}

export function noiseBurst(v: Voice, o: NoiseOptions): void {
  const src = v.ctx.createBufferSource();
  src.buffer = v.noise;
  const filter = v.ctx.createBiquadFilter();
  const amp = v.ctx.createGain();
  const t = v.t + (o.at ?? 0);
  filter.type = o.filter;
  if (o.q !== undefined) filter.Q.value = o.q;
  filter.frequency.setValueAtTime(o.fromHz, t);
  filter.frequency.exponentialRampToValueAtTime(o.toHz, t + o.seconds);
  envelope(amp, t, o.seconds, o.gain);
  src.connect(filter).connect(amp).connect(v.out);
  src.start(t);
  src.stop(t + o.seconds + 0.02);
}
