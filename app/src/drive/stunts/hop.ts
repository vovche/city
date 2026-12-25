// Air time of the arcade mode: when the road falls away under a fast car, or it takes a speed bump
// at speed, the car flies on its own momentum and lands again. Height only: walls stay walls.

export const HOP_GRAVITY_MPS2 = 9.8;
/** Below this speed the wheels stay on the road, m/s. */
export const HOP_MIN_MPS = 11;
/** The road's climb rate must drop this much at once to throw the car, m/s. */
const LAUNCH_DROP_MPS = 1.2;
const CLIMB_FOLLOW_PER_S = 9;
const MAX_CLIMB_MPS = 6;
/** A higher step in one frame is new ground, not a ramp, m. */
const MAX_STEP_M = 0.8;
/** Upward speed from a bump: share of the travel speed, within limits. */
const BUMP_LIFT = 0.12;
const BUMP_MIN_MPS = 1.6;
const BUMP_MAX_MPS = 3.2;

export interface Hop {
  readonly airborne: boolean;
  /** A speed bump throws the car up. */
  bump(speed: number): void;
  /**
   * `ground` is the road height under the car, `rolling` the height the wheels would take on
   * it this frame. Returns the height of the car.
   */
  step(dt: number, ground: number, y: number, rolling: number, speed: number): number;
  /** Seconds in the air of the flights that ended since the last call, else 0. */
  takeLanding(): number;
  reset(): void;
}

export function createHop(): Hop {
  let airborne = false;
  let climb = 0;
  let lastGround = NaN;
  let rise = 0;
  let airS = 0;
  let landed = 0;
  let kick = 0;

  return {
    get airborne() {
      return airborne;
    },
    bump(speed) {
      if (!airborne) kick = Math.min(BUMP_MAX_MPS, Math.max(BUMP_MIN_MPS, speed * BUMP_LIFT));
    },
    step(dt, ground, y, rolling, speed) {
      const step = Number.isNaN(lastGround) ? 0 : ground - lastGround;
      lastGround = ground;
      const now = Math.abs(step) > MAX_STEP_M ? 0 : step / dt;
      if (!airborne) {
        const before = climb;
        const bounded = Math.min(MAX_CLIMB_MPS, Math.max(-MAX_CLIMB_MPS, now));
        climb += (bounded - climb) * (1 - Math.exp(-CLIMB_FOLLOW_PER_S * dt));
        const thrown = speed >= HOP_MIN_MPS && before > 0 && before - now > LAUNCH_DROP_MPS;
        if (kick > 0 || thrown) {
          airborne = true;
          rise = kick > 0 ? kick : before;
          kick = 0;
          airS = 0;
        } else return rolling;
      }
      airS += dt;
      rise -= HOP_GRAVITY_MPS2 * dt;
      const next = y + rise * dt;
      if (next > ground || rise > 0) return Math.max(next, ground);
      airborne = false;
      climb = 0;
      landed += airS;
      return ground;
    },
    takeLanding() {
      const air = landed;
      landed = 0;
      return air;
    },
    reset() {
      airborne = false;
      climb = rise = airS = landed = kick = 0;
      lastGround = NaN;
    },
  };
}
