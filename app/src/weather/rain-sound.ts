// The patter and hiss of rain: short overlapping bursts of filtered noise.
import type { AudioEngine } from '../audio/engine';
import { noiseBurst } from '../audio/synth';

export const RAIN_SOUND_EVERY_S = 0.35;

export function playRain(audio: Pick<AudioEngine, 'play'>, strength: number): void {
  audio.play({ sound: 'rain', gain: strength }, v => {
    noiseBurst(v, { filter: 'highpass', fromHz: 2200, toHz: 2000, seconds: 1.4, gain: 0.05 });
    noiseBurst(v, { filter: 'lowpass', fromHz: 700, toHz: 600, seconds: 1.4, gain: 0.07 });
  });
}
