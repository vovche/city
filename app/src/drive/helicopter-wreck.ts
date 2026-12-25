// The few seconds after a crash: the helicopter drops, tips over, loses its rotors and smokes,
// with the chips, dust and sounds of the city's crashes. Friendly: nobody is hurt.
import type { Scene } from '@babylonjs/core/scene';
import { createCrashEffects, type CrashEffectsOptions } from '../destruction/crash-effects';
import type { HelicopterFlightState, HelicopterHit } from './helicopter-flight';
import type { HelicopterModel } from './helicopter-model';
import type { HelicopterWorld } from './helicopter-obstacles';

export const WRECK_S = 4.5;
const GRAVITY_MPS2 = 12;
const TIP_PITCH_RAD = 0.22;
const TIP_ROLL_RAD = 0.42;
const TIP_PER_S = 3;
const SMOKE_EVERY_S = 0.12;
/** The rotor flies up and away: sideways, up and spin, per second. */
const ROTOR_AWAY = { side: 3.2, up: 4, spin: 14 } as const;

export interface HelicopterWreck {
  readonly active: boolean;
  start(state: HelicopterFlightState, hit: HelicopterHit): void;
  /** Returns true on the frame the wreck is over. */
  update(dt: number, state: HelicopterFlightState, world: HelicopterWorld): boolean;
  /** Puts the model back in one piece. */
  repair(): void;
  dispose(): void;
}

export function createHelicopterWreck(
  scene: Scene,
  model: HelicopterModel,
  options: CrashEffectsOptions,
): HelicopterWreck {
  const effects = createCrashEffects(scene, options);
  const rotorHome = model.mainRotor.position.clone();
  const tailHome = model.tailRotor.position.clone();
  let left = 0;
  let age = 0;
  let smokeIn = 0;

  const repair = (): void => {
    left = 0;
    model.body.rotation.setAll(0);
    model.mainRotor.position.copyFrom(rotorHome);
    model.mainRotor.rotation.setAll(0);
    model.tailRotor.position.copyFrom(tailHome);
    model.tailRotor.rotation.setAll(0);
  };

  return {
    get active() {
      return left > 0;
    },
    start(state, hit) {
      left = WRECK_S;
      age = 0;
      smokeIn = 0;
      // The blur gives way to the blades that fly off.
      for (const blades of model.blades) blades.visibility = 1;
      for (const disc of model.discs) disc.setEnabled(false);
      const vx = -Math.sin(state.yaw) * state.speed;
      const vz = -Math.cos(state.yaw) * state.speed;
      const at = { x: state.x, z: state.z, vx, vz, closing: hit.speed + 8, ground: state.y };
      effects.hit({ material: 'metal', y: state.y + 1.6, ...at });
      effects.hit({ material: 'glass', y: state.y + 1.8, ...at });
      effects.hit({ material: hit.kind === 'tree' ? 'tree' : 'wall', y: state.y + 1.2, ...at });
      effects.shake(at.closing);
      state.speed = 0;
      state.vy = 0;
      state.grounded = false;
    },
    update(dt, state, world) {
      effects.update(dt);
      if (left <= 0) return false;
      left -= dt;
      age += dt;
      const floor = world.floorAt(state.x, state.z, state.yaw, state.y).height;
      if (state.y > floor) {
        state.vy -= GRAVITY_MPS2 * dt;
        state.y = Math.max(floor, state.y + state.vy * dt);
        if (state.y === floor) {
          state.vy = 0;
          effects.dust(state.x, state.y + 0.3, state.z, 1);
          effects.sound('thud', 1);
          effects.sound('metal', 0.8);
          state.grounded = true;
        }
      }
      const tip = Math.min(1, age * TIP_PER_S);
      model.body.rotation.x = TIP_PITCH_RAD * tip;
      model.body.rotation.z = TIP_ROLL_RAD * tip;
      model.mainRotor.position.x += ROTOR_AWAY.side * dt;
      model.mainRotor.position.y += (ROTOR_AWAY.up - GRAVITY_MPS2 * 0.5 * age) * dt;
      model.mainRotor.rotation.y += ROTOR_AWAY.spin * Math.max(0, 1 - age / 2) * dt;
      model.mainRotor.rotation.z = Math.min(0.9, age);
      model.tailRotor.position.y = Math.max(0.4, tailHome.y - age * age * 3);
      model.tailRotor.position.x = tailHome.x + Math.min(age, 1) * 1.2;
      smokeIn -= dt;
      if (smokeIn <= 0) {
        smokeIn = SMOKE_EVERY_S;
        effects.steam(state.x, state.y + 2.2, state.z, 1);
      }
      return left <= 0;
    },
    repair,
    dispose() {
      effects.dispose();
    },
  };
}
