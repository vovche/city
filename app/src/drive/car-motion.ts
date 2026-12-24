// What the body and the wheels of a car do while it moves, read from its poses alone: rolled and
// steered wheels, brake lamps, and the body leaning on its springs. Only the picture: the physics
// never sees any of it.

/** Larger jumps between poses are teleports (park, board): nothing moves for them. */
const TELEPORT_M = 3;
const MAX_STEER_RAD = 0.5;
/** Per-pose smoothing of a steering angle guessed from the path (0…1). */
const STEER_FOLLOW = 0.3;
const MIN_STEER_TRAVEL_M = 0.02;
const FULL_TURN = Math.PI * 2;

/** Lean per m/s² and its limits, rad. */
const PITCH_PER_MPS2 = 0.0062;
const ROLL_PER_MPS2 = 0.0085;
const MAX_LEAN_RAD = 0.06;
/** Spring of the body, 1/s² and 1/s: about 1.4 swings a second, two of them visible. */
const SPRING = 78;
const DAMPING = 7.2;
const LONGEST_STEP_S = 0.05;
/** The road shakes the body a little more the faster it goes, m. */
const BOB_PER_MPS = 0.00035;
const MAX_BOB_M = 0.006;
/** Measured speed follows the poses at this rate, 1/s: single uneven frames must not shake. */
const SPEED_FOLLOW_PER_S = 14;
/** Losing speed faster than coasting does, m/s². */
const BRAKING_MPS2 = 2.6;
const BRAKE_FOLLOW_PER_S = 12;

export interface CarMotionState {
  /** Rolled wheel angle, rad, and the front wheels, rad, + = left. */
  spin: number;
  steer: number;
  /** Body over the wheels: + pitch = nose down, + roll = right side up, rad; height, m. */
  pitch: number;
  roll: number;
  heave: number;
  /** 0…1. */
  brake: number;
}

export interface CarMotion {
  readonly state: CarMotionState;
  /** `wheels`: known angle of the front wheels, rad, + = left; else they follow the path. */
  step(x: number, z: number, yaw: number, dt: number, wheels?: number): void;
}

const clamp = (value: number, limit: number): number => Math.min(Math.max(value, -limit), limit);
const wrap = (angle: number): number => angle - Math.round(angle / FULL_TURN) * FULL_TURN;

export function createCarMotion(wheelRadius: number, wheelbase: number): CarMotion {
  const state: CarMotionState = { spin: 0, steer: 0, pitch: 0, roll: 0, heave: 0, brake: 0 };
  let last: { x: number; z: number; yaw: number } | null = null;
  let speed = 0;
  let acceleration = 0;
  let pitchRate = 0;
  let rollRate = 0;
  let distance = 0;

  const settle = (dt: number, wantPitch: number, wantRoll: number): void => {
    pitchRate += ((wantPitch - state.pitch) * SPRING - pitchRate * DAMPING) * dt;
    rollRate += ((wantRoll - state.roll) * SPRING - rollRate * DAMPING) * dt;
    state.pitch = clamp(state.pitch + pitchRate * dt, MAX_LEAN_RAD);
    state.roll = clamp(state.roll + rollRate * dt, MAX_LEAN_RAD);
  };

  return {
    state,
    step(x, z, yaw, elapsed, wheels) {
      const dt = Math.min(elapsed, LONGEST_STEP_S);
      const from = last;
      last = { x, z, yaw };
      if (!from || Math.hypot(x - from.x, z - from.z) > TELEPORT_M) {
        speed = acceleration = pitchRate = rollRate = 0;
        state.pitch = state.roll = state.heave = state.brake = 0;
        if (wheels !== undefined) state.steer = wheels;
        return;
      }
      // Nose at −z locally: forward = (−sin yaw, −cos yaw).
      const travel = -(x - from.x) * Math.sin(yaw) - (z - from.z) * Math.cos(yaw);
      const turn = wrap(yaw - from.yaw);
      state.spin = (state.spin + travel / wheelRadius) % FULL_TURN;
      if (wheels !== undefined) state.steer = wheels;
      else if (Math.abs(travel) > MIN_STEER_TRAVEL_M) {
        const target = clamp(Math.atan((turn / travel) * wheelbase), MAX_STEER_RAD);
        state.steer += (target - state.steer) * STEER_FOLLOW;
      }
      if (!(dt > 0)) return;
      const follow = 1 - Math.exp(-dt * SPEED_FOLLOW_PER_S);
      const before = speed;
      speed += (travel / dt - speed) * follow;
      acceleration += ((speed - before) / dt - acceleration) * follow;
      settle(
        dt,
        -acceleration * PITCH_PER_MPS2,
        // A left turn (yaw grows) throws the body to the right.
        -((speed * turn) / dt) * ROLL_PER_MPS2,
      );
      distance += Math.abs(travel);
      const bob = Math.min(Math.abs(speed) * BOB_PER_MPS, MAX_BOB_M);
      state.heave = bob * (Math.sin(distance * 1.9) + 0.6 * Math.sin(distance * 4.3 + 1));
      const slowing = acceleration * Math.sign(speed) < -BRAKING_MPS2 && Math.abs(speed) > 0.4;
      state.brake += ((slowing ? 1 : 0) - state.brake) * (1 - Math.exp(-dt * BRAKE_FOLLOW_PER_S));
    },
  };
}
