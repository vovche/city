// Continuous voices use the same master, ducking and lifetime tracking as one-shot effects.
import { engineHz, engineLoad } from '../drive/engine-speed';
import { holdAmbience } from './ambience';
import { electricNote, type ElectricNote } from './ev-hum';
import type { AudioEngine } from './engine';
import { engineProfile, recordingFor, recordingRate, type Recording } from './engine-recordings';
import { noiseBurst, tone, type Voice } from './synth';

export { engineHz };

const UPDATE_S = 0.06;
const RELEASE_S = 0.18;
const STOP_S = 0.42;
const SMOOTH_S = 0.045;
const CITY_DRIFT_S = 13;

export type StreetMix = {
  hz: number;
  level: number;
  hiss: number;
  pan: number;
  electric?: ElectricNote | undefined;
};
type LayerKind = 'engine' | 'noise' | 'city';
type SourceKind = LayerKind | 'tyres' | 'electric';

function sourceFor(source: LayerKind, mix: StreetMix): SourceKind {
  if (source !== 'engine') return source;
  if (mix.electric) return 'electric';
  return mix.level > 0 ? 'engine' : 'tyres';
}

type Output = Pick<AudioEngine, 'play' | 'muted'> & Partial<Pick<AudioEngine, 'volume'>>;

// Extend the stop time while updates arrive. Pausing, leaving a vehicle or hiding the tab
// lets the sound fade out even if the game never gets another frame.
function voice(
  { ctx, out, noise, t }: Voice,
  sourceKind: SourceKind,
  initial: StreetMix,
  profile?: ReturnType<typeof engineProfile>,
  clip?: Recording,
) {
  const city = sourceKind === 'city';
  const washOnly = city || sourceKind === 'noise';
  const drift: AudioParam[] | undefined = city ? [] : undefined;
  const pan = ctx.createStereoPanner();
  pan.pan.value = initial.pan;
  const gate = ctx.createGain();
  gate.gain.value = 0;
  pan.connect(gate).connect(out);
  const rumble = ctx.createGain();
  const air = ctx.createGain();
  rumble.gain.value = air.gain.value = 0;
  rumble.connect(pan);
  air.connect(pan);
  const sources: AudioScheduledSourceNode[] = [];
  const filtered = (output: AudioNode, frequency: number, q: number) => {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    drift?.push(source.playbackRate);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = q;
    source.connect(filter).connect(output);
    source.start(t, Math.random() * noise.duration);
    sources.push(source);
    return filter.frequency;
  };
  // A driven EV already has its own tyre layer. A passing one shares this wash with its motor.
  const wash =
    initial.electric && initial.hiss === 0
      ? undefined
      : filtered(air, washOnly ? initial.hz : 700 + initial.hz * 4, 0.7);
  const pitch = profile?.pitch ?? 1;
  let sample: AudioBufferSourceNode | undefined;
  if (clip?.buffer) {
    sample = ctx.createBufferSource();
    sample.buffer = clip.buffer;
    sample.playbackRate.value = recordingRate(initial.hz, pitch);
    sample.loop = true;
    sample.connect(rumble);
    sample.start(t);
    sources.push(sample);
  }
  const notes: { hz: AudioParam; ratio: number }[] = [];
  function note(order: number, level: number): AudioParam {
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    // Smoothing from the default 440 Hz chirps on a vehicle change or late sample.
    const ratio = order * pitch;
    osc.frequency.value = initial.hz * ratio;
    amp.gain.value = level;
    osc.connect(amp).connect(rumble);
    osc.start(t);
    sources.push(osc);
    notes.push({ hz: osc.frequency, ratio });
    return amp.gain;
  }
  let carrier: AudioParam | undefined;
  let gear: AudioParam | undefined;
  if (initial.electric) {
    note(1, 1);
    carrier = note(initial.electric.carrierOrder, initial.electric.carrierGain);
    gear = note(0.5, initial.electric.gearGain);
  } else if (sample) note(1, 0.09);
  else if (sourceKind === 'engine') {
    for (const order of profile?.harmonics ?? [1, 2, 3, 5]) note(order, 1 / order);
  }
  if (washOnly) filtered(rumble, 160, 1.2);
  let stop = Infinity;
  return (mix: StreetMix | null) => {
    const now = ctx.currentTime;
    if (now >= stop || ctx.state === 'closed') return false;
    // A clip that finished loading takes over on the next live tick, never in the fetch callback.
    if (!mix || (!sample && clip?.buffer)) {
      gate.gain.cancelScheduledValues(now);
      gate.gain.setTargetAtTime(0, now, SMOOTH_S);
      return false;
    }
    const ease = (param: AudioParam, next: number) => {
      param.setTargetAtTime(next, now, SMOOTH_S);
    };
    ease(pan.pan, mix.pan);
    ease(rumble.gain, mix.level * (sample ? 3.8 : 1));
    if (sample) ease(sample.playbackRate, recordingRate(mix.hz, pitch));
    if (wash) {
      ease(air.gain, mix.hiss);
      ease(wash, washOnly ? mix.hz : 700 + mix.hz * 4);
    }
    for (const note of notes) ease(note.hz, mix.hz * note.ratio);
    if (mix.electric && gear && carrier) {
      ease(carrier, mix.electric.carrierGain);
      ease(gear, mix.electric.gearGain);
    }
    // The two bands share one second of noise. Vary their rates independently so the
    // same little swells do not line up every second, especially on a quiet winter street.
    drift?.forEach((rate, i) =>
      ease(rate, 1 + 0.12 * Math.sin((now * 2 * Math.PI) / CITY_DRIFT_S + i * 2)),
    );
    if (city) stop = holdAmbience(gate.gain, 1, now);
    else {
      gate.gain.cancelScheduledValues(now);
      ease(gate.gain, 1);
      gate.gain.setTargetAtTime(0, now + RELEASE_S, SMOOTH_S);
      stop = now + STOP_S;
    }
    for (const source of sources) source.stop(stop);
    return true;
  };
}

function layer(audio: Output, sound: string, source: LayerKind = 'noise') {
  let draw: ReturnType<typeof voice> | undefined;
  let active: string | undefined;
  let activeKind: SourceKind | undefined;
  return (mix: StreetMix, model?: string) => {
    if (audio.muted || audio.volume === 0) return;
    const kind = sourceFor(source, mix);
    const same = model === active && kind === activeKind;
    if (same && draw?.(mix)) return;
    if (!same) draw?.(null);
    const name = mix.electric && sound === 'car-engine' ? 'ev-hum' : sound;
    audio.play({ sound: name }, v => {
      const profile = kind === 'engine' ? engineProfile(model) : undefined;
      const clip = profile?.clip ? recordingFor(audio, v.ctx, profile.clip) : undefined;
      active = model;
      activeKind = kind;
      draw = voice(v, kind, mix, profile, clip);
      draw(mix);
    });
  };
}

export function createMotorSound(audio: Output) {
  const engine = layer(audio, 'car-engine', 'engine');
  const tyres = layer(audio, 'car-tyres');
  let wait = 0;
  return (
    dt: number,
    speed: number,
    throttle: number,
    mass: number,
    electric: boolean,
    model?: string,
  ) => {
    if (audio.muted || audio.volume === 0 || dt <= 0) return;
    wait -= dt;
    if (wait > 0) return;
    wait = UPDATE_S;
    const pace = Math.abs(speed);
    if (electric) {
      const note = electricNote(model, speed, throttle);
      if (note) engine({ hz: note.hz, level: note.level, hiss: 0, pan: 0, electric: note }, model);
    } else {
      const load = engineLoad(speed, throttle);
      engine(
        {
          hz: engineHz(speed, mass, load),
          level: 0.046 + 0.065 * load,
          hiss: 0.023 * load,
          pan: 0,
        },
        model,
      );
    }
    const roll = Math.min(1, pace / 25);
    if (roll > 0.02)
      tyres({ hz: 480 + 1200 * roll, level: 0.23 * roll, hiss: 0.16 * roll, pan: 0 });
  };
}

export function playBump(audio: Output, speed: number) {
  audio.play({ sound: 'road-bump', gain: Math.min(1, speed / 14) }, v => {
    tone(v, { fromHz: 116, toHz: 43, gain: 0.23, seconds: 0.18 });
    noiseBurst(v, { filter: 'lowpass', fromHz: 850, toHz: 120, gain: 0.36, seconds: 0.14 });
  });
}

/** Loose joints of a worn suspension answer a blow of the road; `strength` 0…1. */
export function playKnock(audio: Output, strength: number) {
  audio.play({ sound: 'suspension-knock', gain: strength }, v => {
    for (const at of [0.07, 0.16]) {
      tone(v, { at, fromHz: 235, toHz: 120, gain: 0.2, seconds: 0.06 });
      noiseBurst(v, { at, filter: 'bandpass', fromHz: 1500, toHz: 700, gain: 0.16, seconds: 0.04 });
    }
  });
}

/** The motors of a folding roof hum for so long, then the locks catch. */
export function playRoof(audio: Output, seconds: number) {
  audio.play({ sound: 'folding-roof' }, v => {
    tone(v, { type: 'triangle', fromHz: 92, toHz: 118, gain: 0.05, seconds });
    noiseBurst(v, { filter: 'bandpass', fromHz: 420, toHz: 620, gain: 0.04, seconds });
    for (const at of [0, seconds])
      noiseBurst(v, { at, filter: 'lowpass', fromHz: 900, toHz: 160, gain: 0.2, seconds: 0.09 });
  });
}

/** Dry hinges catch a few times before the timber meets its stop. */
export function playGate(audio: Output, seconds: number) {
  audio.play({ sound: 'castle-gate', gain: 0.22 }, v => {
    for (const [fraction, hz] of [
      [0, 187],
      [0.19, 215],
      [0.51, 166],
      [0.8, 201],
    ] as const) {
      const at = seconds * fraction;
      tone(v, { at, type: 'triangle', fromHz: hz, toHz: hz * 0.65, gain: 0.23, seconds: 0.32 });
      noiseBurst(v, {
        at,
        filter: 'bandpass',
        q: 6,
        fromHz: hz * 5,
        toHz: hz * 2,
        gain: 0.45,
        seconds: 0.28,
      });
    }
    tone(v, { at: seconds, fromHz: 105, toHz: 38, gain: 0.52, seconds: 0.29 });
    noiseBurst(v, {
      at: seconds,
      filter: 'lowpass',
      fromHz: 780,
      toHz: 90,
      gain: 0.6,
      seconds: 0.2,
    });
  });
}

export function streetLayers(audio: Output) {
  return {
    city: layer(audio, 'city-ambience', 'city'),
    passing: layer(audio, 'passing-car', 'engine'),
  };
}
