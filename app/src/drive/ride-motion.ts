// How the bicycle and the scooter go: pedalling or motor, coasting, brakes, steering, what the
// ground and the rain take, and what throws the rider off. Pure.
import type { RideKind } from './ride-spots';
import type { SurfaceKind } from './surface-kind';

interface Spec {
  /** Speeds, m/s: usual and with Shift. */
  top: number;
  sprint: number;
  accel: number;
  brake: number;
  /** Slowing with hands off, m/s². */
  coast: number;
  wheelbase: number;
  /** Share of the top speed left on soft ground. */
  ground: Readonly<Record<SurfaceKind, number>>;
}

export const RIDE_SPECS: Readonly<Record<RideKind, Spec>> = {
  bicycle: {
    top: 5.8, sprint: 7.8, accel: 2.2, brake: 5, coast: 0.3, wheelbase: 1.1,
    ground: { asphalt: 1, gravel: 0.8, dirt: 0.75, grass: 0.55, field: 0.4, mud: 0.25 },
  },
  // Small wheels and a speed limiter: smoother to start, worse off the road.
  scooter: {
    top: 6.2, sprint: 6.2, accel: 1.8, brake: 4.5, coast: 0.6, wheelbase: 1,
    ground: { asphalt: 1, gravel: 0.65, dirt: 0.6, grass: 0.4, field: 0.25, mud: 0.15 },
  },
}; // prettier-ignore

/** Walking the vehicle backwards, m/s. */
const BACK_MPS = 1;
const MAX_STEER_RAD = 0.6;
/** Sideways acceleration the tyres hold when dry, m/s². */
const GRIP_MPS2 = 4;
const WET_BRAKE_LOSS = 0.4;
const WET_GRIP_LOSS = 0.35;
/** Softer ground takes more when wet. */
const WET_SOFT_LOSS = 0.3;
/** Hard braking with the bars turned on a wet road faster than this throws the rider, m/s. */
const SKID_MPS = 4.5;
const WET_ENOUGH = 0.5;
/** A wall or a car met faster than this throws the rider, m/s. */
export const CRASH_MPS = 3.5;
/** A pothole taken faster than this throws the rider, m/s. */
export const HOLE_MPS = 5.5;

export interface RideState {
  x: number;
  z: number;
  /** 0 looks to −z. */
  yaw: number;
  speed: number;
  /** Bars, rad, positive to the right. */
  steer: number;
}

export interface RideInput {
  /** −1 brake … 1 go. */
  throttle: number;
  /** −1 left … 1 right. */
  steer: number;
  sprint: boolean;
}

/** One step; the move is left in `state`. True when the wheels slid from under the rider. */
export function stepRide(
  kind: RideKind,
  state: RideState,
  input: RideInput,
  surface: SurfaceKind,
  wet: number,
  dt: number,
): boolean {
  const spec = RIDE_SPECS[kind];
  const soft = surface !== 'asphalt';
  const factor = spec.ground[surface] * (soft ? 1 - WET_SOFT_LOSS * wet : 1);
  const top = (input.sprint ? spec.sprint : spec.top) * factor;
  const braking = input.throttle < 0 && state.speed > 0.2;
  if (braking) {
    state.speed = Math.max(0, state.speed - spec.brake * (1 - WET_BRAKE_LOSS * wet) * dt);
  } else if (input.throttle > 0 && state.speed <= top) {
    state.speed = Math.min(top, Math.max(0, state.speed) + spec.accel * input.throttle * dt);
  } else if (input.throttle < 0) {
    state.speed = -BACK_MPS;
  } else {
    // Rolling to a stand; soft ground holds the wheels, and holds them more above its top speed.
    const drag = spec.coast + (1 - factor) * 2 + (state.speed > top ? 2 : 0);
    state.speed = Math.sign(state.speed) * Math.max(0, Math.abs(state.speed) - drag * dt);
  }
  const grip = GRIP_MPS2 * (1 - WET_GRIP_LOSS * wet);
  const limit = Math.atan((grip * spec.wheelbase) / Math.max(1, state.speed * state.speed));
  const want = input.steer * Math.min(MAX_STEER_RAD, limit);
  state.steer += (want - state.steer) * Math.min(1, dt * 8);
  state.yaw -= (Math.tan(state.steer) * state.speed * dt) / spec.wheelbase;
  state.x -= Math.sin(state.yaw) * state.speed * dt;
  state.z -= Math.cos(state.yaw) * state.speed * dt;
  return braking && wet > WET_ENOUGH && Math.abs(input.steer) > 0.5 && state.speed > SKID_MPS;
}

/**
 * How fast the rider meets what pushed the vehicle back by (pushX, pushZ), m/s. Taken from the
 * angle, not the depth: the first contact of a fast ride is often only a few centimetres in.
 */
export function closingSpeed({ yaw, speed }: RideState, pushX: number, pushZ: number): number {
  const push = Math.hypot(pushX, pushZ);
  if (push < 0.005) return 0;
  return Math.max(0, ((Math.sin(yaw) * pushX + Math.cos(yaw) * pushZ) * speed) / push);
}

/** A crash or a skid at `speed` hurts like a drop of this height, m. */
export const spillDrop = (speed: number): number => 1.2 + Math.max(0, speed - 3) * 0.35;
