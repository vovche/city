// Toy-like crash sounds, synthesised: bodywork, clanging poles, cracking wood, glitter, stone.
import type { AudioEngine } from '../audio/engine';
import { noiseBurst, tone, type Voice } from '../audio/synth';

export type CrashSound = 'metal' | 'clang' | 'wood' | 'glass' | 'stone' | 'thud' | 'zap';

/** The same sound again within this time only makes noise, s. */
const REPEAT_S = 0.09;
const GAIN = 0.55;

const RENDER: Record<CrashSound, (v: Voice, strength: number) => void> = {
  metal(v, strength) {
    noiseBurst(v, { filter: 'lowpass', fromHz: 2600, toHz: 240, seconds: 0.34, gain: 1 });
    noiseBurst(v, { filter: 'bandpass', fromHz: 1900, toHz: 900, q: 5, seconds: 0.2, gain: 0.8 });
    tone(v, { type: 'triangle', fromHz: 130, toHz: 48, seconds: 0.24, gain: 0.9 });
    if (strength < 0.35) return;
    for (const at of [0.09, 0.17, 0.27])
      noiseBurst(v, {
        filter: 'bandpass',
        fromHz: 1400 + Math.random() * 1500,
        toHz: 900,
        q: 9,
        seconds: 0.09,
        gain: 0.5,
        at: at + Math.random() * 0.03,
      });
  },
  clang(v) {
    const base = 300 + Math.random() * 90;
    // Partials of a struck tube are not whole multiples: that is what makes it ring as metal.
    for (const [ratio, gain] of [
      [1, 0.5],
      [2.76, 0.4],
      [5.4, 0.22],
    ] as const)
      tone(v, { fromHz: base * ratio, toHz: base * ratio * 0.985, seconds: 0.9 / ratio, gain });
    noiseBurst(v, { filter: 'bandpass', fromHz: 2400, toHz: 1200, q: 2, seconds: 0.07, gain: 0.7 });
  },
  wood(v) {
    for (const at of [0, 0.045, 0.1])
      noiseBurst(v, {
        filter: 'bandpass',
        fromHz: 700 + Math.random() * 700,
        toHz: 260,
        q: 2.5,
        seconds: 0.09,
        gain: 1.1 - at * 5,
        at,
      });
    tone(v, { type: 'triangle', fromHz: 190, toHz: 85, seconds: 0.13, gain: 0.6 });
  },
  glass(v) {
    for (let i = 0; i < 7; i++)
      tone(v, {
        fromHz: 2300 + Math.random() * 3800,
        toHz: 2000 + Math.random() * 2500,
        seconds: 0.12 + Math.random() * 0.18,
        gain: 0.16,
        at: i * 0.035 + Math.random() * 0.02,
      });
    noiseBurst(v, { filter: 'highpass', fromHz: 4200, toHz: 6000, seconds: 0.22, gain: 0.4 });
  },
  stone(v) {
    noiseBurst(v, { filter: 'lowpass', fromHz: 900, toHz: 120, seconds: 0.4, gain: 1.2 });
    tone(v, { fromHz: 95, toHz: 40, seconds: 0.3, gain: 0.9 });
  },
  thud(v) {
    noiseBurst(v, { filter: 'lowpass', fromHz: 420, toHz: 90, seconds: 0.2, gain: 1 });
    tone(v, { fromHz: 110, toHz: 45, seconds: 0.2, gain: 0.8 });
  },
  zap(v) {
    for (const at of [0, 0.07, 0.11])
      noiseBurst(v, {
        filter: 'highpass',
        fromHz: 3000,
        toHz: 5200,
        q: 4,
        seconds: 0.05,
        gain: 0.5,
        at,
      });
  },
};

export interface CrashSounds {
  /** `strength` 0…1 */
  play(sound: CrashSound, strength: number): void;
  update(dt: number): void;
}

export function createCrashSounds(audio: Pick<AudioEngine, 'play'>): CrashSounds {
  const quiet = new Map<CrashSound, number>();
  let now = 0;
  return {
    play(sound, strength) {
      if (now < (quiet.get(sound) ?? -1)) return;
      quiet.set(sound, now + REPEAT_S);
      const level = Math.min(1, Math.max(0.15, strength));
      audio.play({ sound: `crash-${sound}`, gain: GAIN * level }, voice =>
        RENDER[sound](voice, level),
      );
    },
    update(dt) {
      now += dt;
    },
  };
}
