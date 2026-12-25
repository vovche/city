// Spins the rotors up and down; at speed the blades give way to a soft blurred disc.
import type { HelicopterModel } from './helicopter-model';

const MAX_IDLE_RAD_S = 0.35;
const MAX_ACTIVE_RAD_S = 22;
const SPOOL_PER_S = 1.6;
/** Blades start to fade at this share of full speed and the disc takes over. */
const BLUR_FROM = 0.45;
const BLUR_TO = 0.85;
const BLADES_LEFT = 0.3;
const TAIL_RATIO = 1.7;

export interface HelicopterRotors {
  update(dt: number, running: boolean): void;
}

export function createHelicopterRotors(model: HelicopterModel): HelicopterRotors {
  let angle = 0;
  let speed = 0;
  return {
    update(dt, running) {
      const target = running ? MAX_ACTIVE_RAD_S : 0;
      speed += (target - speed) * Math.min(1, dt * SPOOL_PER_S);
      if (!running && speed < MAX_IDLE_RAD_S) speed = MAX_IDLE_RAD_S;
      angle += speed * dt;
      model.mainRotor.rotation.y = angle;
      model.tailRotor.rotation.x = angle * TAIL_RATIO;
      const blur = Math.min(
        1,
        Math.max(0, (speed / MAX_ACTIVE_RAD_S - BLUR_FROM) / (BLUR_TO - BLUR_FROM)),
      );
      for (const blades of model.blades) blades.visibility = 1 - blur * (1 - BLADES_LEFT);
      for (const disc of model.discs) {
        disc.setEnabled(blur > 0.02);
        disc.visibility = blur;
      }
    },
  };
}
