// The panic of the town in the running game: tells the passers-by and the drivers, and lets the
// screams be heard.
import { tone, type Voice } from '../audio/synth';
import { createPanic } from '../police/panic';
import type { Session } from './session';

const HEARD_M = 80;

const scream =
  (hz: number) =>
  (voice: Voice): void => {
    tone(voice, { type: 'sawtooth', fromHz: hz, toHz: hz * 1.7, seconds: 0.25, gain: 0.25 });
    tone(voice, {
      type: 'sawtooth',
      fromHz: hz * 1.7,
      toHz: hz,
      seconds: 0.4,
      gain: 0.2,
      at: 0.25,
    });
  };

export function createTownPanic(s: Session) {
  const panic = createPanic();
  let cryIn = 0;
  return {
    shot: panic.shot,
    update(dt: number): void {
      const at = panic.step(dt);
      s.pedestrians?.panic(at);
      s.traffic?.panic(at);
      if (!at) return void (cryIn = 0);
      if ((cryIn -= dt) > 0) return;
      cryIn = 0.5 + Math.random();
      const ear = s.scene.activeCamera?.globalPosition;
      const gain = ear ? 0.6 * (1 - Math.hypot(ear.x - at.x, ear.z - at.z) / HEARD_M) : 0;
      if (gain > 0) s.audio.play({ sound: 'scream', gain }, scream(500 + Math.random() * 500));
    },
  };
}
