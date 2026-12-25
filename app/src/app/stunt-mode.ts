// The arcade option «Трюки й турбо»: watches the driven car, earns charge and burns it.
// With the option off nothing here touches the game.
import { createNitroEffects } from './stunt-effects';
import { createNearTracker, type PassingCar } from '../drive/stunts/near-miss';
import {
  breakCombo,
  CHARGE_MAX,
  createStuntState,
  stepNitro,
  stepStunts,
  type Observation,
} from '../drive/stunts/rules';
import { createNitroHud, type NitroHud } from '../ui/nitro-hud';
import { boxFromPose } from '../drive/city-collision';
import { createTreeTrunks } from '../destruction/tree-trunks';
import { drivenSize } from './driving';
import type { Session } from './session';

/** Things further than this from the car cannot be a near miss this frame, m. */
const LOOK_M = 9;
/** Nothing is earned with a person this close ahead, m. */
const PEOPLE_M = 14;
const PASSING_PROPS = new Set(['concretePole', 'woodPole', 'lamp', 'trafficLight', 'sign']);

export interface StuntMode {
  /** Before the car is driven: true or false while the option is on, undefined while it is off. */
  nitro(held: boolean, dt: number): boolean | undefined;
  /** After the car and the cameras of this frame. */
  update(dt: number): void;
}

export function createStuntMode(s: Session): StuntMode {
  const state = createStuntState();
  const tracker = createNearTracker();
  const trunks = createTreeTrunks((minX, minZ, maxX, maxZ) =>
    s.zp.treesInBox(minX, minZ, maxX, maxZ),
  );
  const car: PassingCar = { x: 0, z: 0, yaw: 0, halfLength: 2.2, halfWidth: 0.9 };
  let hud: NitroHud | null = null;
  let effects: ReturnType<typeof createNitroEffects> | null = null;
  let burning = false;
  let touchHeld = false;
  let active = false;

  const gaps = (dt: number): readonly number[] => {
    const { x, z } = car;
    s.collision?.forEachCar(x, z, LOOK_M, (source, id, box) =>
      tracker.see(`${source}${id}`, box, car),
    );
    s.traffic?.forEachNearbyCar(x, z, LOOK_M, ({ index, to, length, width }) =>
      tracker.see(`t${index}`, boxFromPose(to.x, to.z, to.yaw, length / 2, width / 2), car),
    );
    for (const { box } of trunks(x, z, LOOK_M)) tracker.see(`w${box.cx},${box.cz}`, box, car);
    s.destruction?.forEachThing(x, z, LOOK_M, ({ kind, key, box }) => {
      if (PASSING_PROPS.has(kind)) tracker.see(key, box, car);
    });
    return tracker.end(dt);
  };

  const stop = (): void => {
    if (!active) return;
    active = burning = touchHeld = false;
    breakCombo(state);
    tracker.reset();
    hud?.setVisible(false);
    effects?.off();
    s.drive?.setArcade(false);
  };

  s.onDispose(() => {
    hud?.dispose();
    effects?.dispose();
  });

  return {
    nitro(held, dt) {
      if (!s.stuntsOn) return undefined;
      const was = burning;
      burning = !s.impacts.kind() && stepNitro(state, held || touchHeld, burning, dt);
      effects ??= createNitroEffects(s);
      if (burning && !was) effects.ignite();
      return burning;
    },
    update(dt) {
      const drive = s.drive;
      if (!s.stuntsOn || !s.driveActive || !drive || s.impacts.kind() || !(dt > 0)) {
        stop();
        return;
      }
      if (!active) {
        active = true;
        drive.setArcade(true);
        hud ??= createNitroHud(held => (touchHeld = held));
        hud.setVisible(true);
      }
      effects ??= createNitroEffects(s);
      const pose = drive.pose();
      const motion = drive.motion();
      const size = drivenSize(s);
      car.x = pose.x;
      car.z = pose.z;
      car.yaw = pose.yaw;
      car.halfLength = size.length / 2;
      car.halfWidth = size.width / 2;
      const feet = { x: pose.x, y: pose.y, z: pose.z };
      const arcade = drive.arcade();
      // A touch voids every pass that is under way.
      if (arcade.crashed) tracker.reset();
      const observed: Observation = {
        speed: motion.travel,
        slipAngle: motion.slipAngle,
        slide: motion.slide,
        airborne: arcade.airborne,
        landedS: arcade.landedS,
        nearGaps: gaps(dt),
        crashed: arcade.crashed,
        people: !!s.pedestrians?.inFront(feet, pose.yaw, PEOPLE_M),
      };
      for (const award of stepStunts(state, observed, dt)) hud?.popup(award);
      hud?.set(state.charge / CHARGE_MAX, burning);
      effects.update(dt, burning, pose);
    },
  };
}
