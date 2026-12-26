// The only voice of an electric car: a faint whine that climbs with the speed, made of short
// overlapping tones.
import type { AudioEngine } from './engine';
import { tone } from './synth';

export const EV_HUM_EVERY_S = 0.12;
const SILENT_BELOW_MPS = 0.6;
const BASE_HZ = 180;
const HZ_PER_MPS = 22;

const due = new WeakMap<object, number>();

/** Call once per driving step with the car's speed, m/s. */
export function playEvHum(audio: Pick<AudioEngine, 'play'>, dt: number, speed: number): void {
  const pace = Math.abs(speed);
  const wait = (due.get(audio) ?? 0) - dt;
  if (wait > 0 || pace < SILENT_BELOW_MPS) {
    due.set(audio, Math.max(0, wait));
    return;
  }
  due.set(audio, EV_HUM_EVERY_S);
  const hz = BASE_HZ + pace * HZ_PER_MPS;
  audio.play({ sound: 'ev-hum', gain: Math.min(1, 0.3 + pace / 30) }, v => {
    const seconds = EV_HUM_EVERY_S * 2;
    tone(v, { fromHz: hz, toHz: hz * 1.01, seconds, gain: 0.035 });
    tone(v, { fromHz: hz * 2.52, toHz: hz * 2.54, seconds, gain: 0.012 });
  });
}
