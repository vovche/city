// What the ground and the weather do to the driven car, substep by substep.
import { blackIce, iceAt } from '../season/ice';
import { seasonNow } from '../season/state';
import { weatherNow } from '../weather/state';
import { createBog, stepBog, type BogEvent } from './bog';
import { spotAt } from './potholes';
import type { SurfaceKind } from './surface-kind';
import { tractionFor, type Traction } from './traction';
import { stopVehicle, travelSpeed, type VehicleInput, type VehicleState } from './vehicle-dynamics';

/** Grip left in a deep puddle on a hard road. */
const PUDDLE_GRIP = 0.6;
/** Speed left after a wheel fell into a hole. */
const JOLT_KEEP = 0.75;

export function createRoughRide(kindAt: (x: number, z: number) => SurfaceKind) {
  let bog = createBog();
  let offroad = false;
  let traction: Traction = tractionFor('asphalt', 0);
  return {
    get stuck() {
      return bog.stuck;
    },
    setOffroad(next: boolean) {
      offroad = next;
    },
    reset() {
      bog = createBog();
    },
    /** Before `stepVehicle`; `paved`: on a bridge or in the air, whatever lies below. */
    step(
      x: number,
      z: number,
      car: VehicleState,
      input: VehicleInput,
      paved: boolean,
      dt: number,
    ): BogEvent {
      // Frozen ground neither soaks nor swallows a wheel.
      const winter = seasonNow.winter;
      const wet = winter ? 0 : weatherNow.wet;
      const under = paved ? 'asphalt' : kindAt(x, z);
      const kind = winter ? 'asphalt' : under;
      const spot = paved || winter ? null : spotAt(x, z, kindAt);
      const slick = !winter
        ? null
        : blackIce(x, z) || (!paved && iceAt(x, z) !== null)
          ? 'ice'
          : 'snow';
      const speed = travelSpeed(car);
      const throttle = input.throttle;
      const event = stepBog(
        bog,
        { kind, wet, offroad, hole: spot?.hole ?? false, speed, throttle },
        dt,
      );
      if (event === 'jolt') {
        car.speed *= JOLT_KEEP;
        car.slip *= JOLT_KEEP;
      }
      traction = tractionFor(under, wet, offroad, slick);
      if (spot && !spot.hole) traction.grip *= 1 - (1 - PUDDLE_GRIP) * wet;
      traction.top *= 1 - 0.6 * bog.sink;
      input.traction = traction;
      if (bog.stuck) {
        stopVehicle(car);
        input.throttle = 0;
        input.boost = input.handbrake = false;
        delete input.nitro;
      } else if (traction.wander > 0) {
        // The same ruts throw the car the same way every time.
        const rut = Math.sin(x * 0.9 + z * 0.35) * Math.sin(z * 0.6 - x * 0.2);
        car.slip += rut * traction.wander * Math.min(speed / 8, 1) * dt;
      }
      return event;
    },
  };
}
