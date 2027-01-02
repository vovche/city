// The voices of the stands, for the football and for the hockey.
import type { AudioEngine } from '../audio/engine';
import { noiseBurst, tone } from '../audio/synth';

const EVERY_MS = 360;

export function standsSound(audio: AudioEngine, sound: string) {
  let next = 0;
  return (now: number, gain: number, roar: boolean): void => {
    if (now <= next) return;
    next = now + EVERY_MS;
    audio.play({ sound, gain: gain * (roar ? 0.58 : 0.18) }, voice => {
      // Overlap syllables in three vocal bands; add isolated claps and whistles.
      for (const hz of [310, 610, 1150])
        noiseBurst(voice, {
          filter: 'bandpass',
          q: 2.2,
          fromHz: hz,
          toHz: hz * (0.85 + Math.random() * 0.4),
          seconds: 1.9,
          gain: 0.36,
          at: Math.random() * 0.22,
        });
      for (let i = 0; i < (roar ? 14 : 2); i++)
        noiseBurst(voice, {
          filter: 'highpass',
          fromHz: 1100,
          toHz: 2200,
          seconds: 0.08,
          gain: 0.12,
          at: Math.random() * 0.42,
        });
      if (roar && Math.random() < 0.2)
        tone(voice, { fromHz: 1890, toHz: 1580, seconds: 0.42, gain: 0.043 });
    });
  };
}
