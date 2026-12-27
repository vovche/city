import { noiseBurst, tone } from '../audio/synth';
import type { Session } from './session';

export function latch(s: Session, closing: boolean) {
  s.audio.play({ sound: 'service-latch', gain: closing ? 0.27 : 0.16 }, v => {
    noiseBurst(v, { filter: 'bandpass', fromHz: 3350, toHz: 1184, seconds: 0.085, gain: 0.62 });
    tone(v, { fromHz: closing ? 139 : 213, toHz: 52, seconds: 0.216, gain: 0.55, at: 0.04 });
    noiseBurst(v, {
      filter: 'lowpass',
      fromHz: 1123,
      toHz: 178,
      seconds: 0.19,
      gain: 0.8,
      at: 0.045,
    });
  });
}
