// The nitro burner: a whoosh when it lights and short overlapping roars while it burns.
import type { AudioEngine } from './engine';
import { noiseBurst, tone } from './synth';

export const NITRO_SOUND_EVERY_S = 0.1;

export function playNitroStart(audio: Pick<AudioEngine, 'play'>): void {
  audio.play({ sound: 'nitro-start' }, v => {
    noiseBurst(v, { filter: 'bandpass', fromHz: 300, toHz: 2600, seconds: 0.45, gain: 0.35 });
    tone(v, { type: 'triangle', fromHz: 90, toHz: 260, seconds: 0.4, gain: 0.2 });
  });
}

export function playNitroRoar(audio: Pick<AudioEngine, 'play'>): void {
  audio.play({ sound: 'nitro' }, v => {
    noiseBurst(v, { filter: 'lowpass', fromHz: 900, toHz: 500, seconds: 0.2, gain: 0.22 });
    tone(v, { type: 'triangle', fromHz: 130, toHz: 115, seconds: 0.18, gain: 0.1 });
  });
}
