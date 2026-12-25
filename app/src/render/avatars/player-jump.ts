// The jump of the own body, in step with the physics of the walker: crouch with the arms back,
// push off, fly with the arms up and the knees drawn in, land and give in the knees. Somebody who
// runs leaps from one stride into the next instead. No Babylon imports.
import { changeAct, type ArmPose, type CrowdPose, type CrowdRig } from './crowd-pose';
import { clipPlace } from './people-clips';

export interface JumpStep {
  dt: number;
  airborne: boolean;
  /** Gathers for a jump on the spot. */
  windup: boolean;
  /** Vertical speed, m/s. */
  vy: number;
  /** Speed over the ground, m/s. */
  speed: number;
}
export interface PlayerJump {
  /** True while the jump has the body; the caller then leaves the act of the pose alone. */
  step(rig: CrowdRig, pose: CrowdPose, step: JumpStep): boolean;
}

/** Moments of the clip `jump`, s: standing, deepest crouch, off the ground, back on it, deepest. */
export const JUMP_CLIP = {
  stand: 0.05,
  crouch: 0.37,
  off: 0.63,
  touch: 1.02,
  low: 1.17,
  end: 1.55,
};
/** Speed a jump leaves the ground with, m/s (JUMP_SPEED_MPS of the walker). */
const TAKE_OFF_MPS = 4;
/** Longer falls hold the pose a little after the clip would touch the ground. */
const LONGEST_FALL = 1.15;
const WINDUP_S = 0.12;
const LAND_S = 0.5;
const LAND_RUNNING_S = 0.24;
/** Harmless steps down do not bend the knees, m/s. */
const HARD_LANDING_MPS = 1.5;
/** Somebody faster than this leaps, m/s. */
const LEAP_FROM_MPS = 2;
const FADE_IN_PER_S = 16;
const ARMS_PER_S = 14;
/** Phases of the run with the legs furthest apart, and how fast a leap gets there. */
const SPLITS = [0.24, 0.74];
const SPLIT_PER_S = 12;
/** The legs go on a little during a leap, cycles per second. */
const LEAP_DRIFT = 0.12;
const TUCK = { standing: 0.75, leaping: 0.3 };
const LEAP_LEAN = 0.16;
const RUN_LANDING_WEIGHT = 0.55;

type Way = readonly [number, number, number];
type Arms = readonly [upper: Way, lower: Way];
const ARMS_BACK: Arms = [[0.28, -0.75, -0.65], [0.15, -0.9, -0.35]]; // prettier-ignore
const ARMS_UP: Arms = [[0.55, 0.55, 0.6], [0.25, 0.95, 0.25]]; // prettier-ignore
const ARMS_OUT: Arms = [[0.8, -0.35, 0.45], [0.45, -0.1, 0.85]]; // prettier-ignore

const clamp = (x: number, most = 1): number => Math.min(most, Math.max(0, x));
const smooth = (x: number): number => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, share: number): number => a + (b - a) * share;

function moveArm(arm: ArmPose, [upper, lower]: Arms, weight: number, share: number): void {
  const at = arm.weight < 0.05 ? 1 : share;
  for (let k = 0; k < 3; k++) {
    arm.upper[k]! += (upper[k]! - arm.upper[k]!) * at;
    arm.lower[k]! += (lower[k]! - arm.lower[k]!) * at;
  }
  arm.weight += (weight - arm.weight) * share;
}

export function createPlayerJump(): PlayerJump {
  /** Seconds since the crouch began and since the ground came back; null = not in it. */
  let crouchS: number | null = null;
  let landS: number | null = null;
  let flying = false;
  let leaping = false;
  let fallMps = 0;

  /** Steers the arms, or lets them hang again. */
  const arms = (pose: CrowdPose, to: Arms | null, weight: number, dt: number): void => {
    const share = Math.min(1, dt * ARMS_PER_S);
    for (const arm of pose.arms)
      moveArm(arm, to ?? [arm.upper, arm.lower] as unknown as Arms, to ? weight : 0, share); // prettier-ignore
  };
  const show = (pose: CrowdPose, timeS: number, weight: number): void => {
    if (pose.act !== 'jump') changeAct(pose, 'jump');
    pose.actS = timeS;
    pose.actWeight = weight;
  };
  const easeIn = (pose: CrowdPose, dt: number): number =>
    Math.min(1, (pose.act === 'jump' ? pose.actWeight : 0) + dt * FADE_IN_PER_S);

  const fly = (rig: CrowdRig, pose: CrowdPose, { dt, vy }: JumpStep): void => {
    const share = clamp((TAKE_OFF_MPS - vy) / (2 * TAKE_OFF_MPS), LONGEST_FALL);
    const bow = Math.sin(Math.PI * clamp(share));
    const most = leaping ? TUCK.leaping : TUCK.standing;
    pose.tuck += (most * bow - pose.tuck) * Math.min(1, dt * ARMS_PER_S);
    if (leaping) {
      const to = SPLITS.reduce((a, b) =>
        Math.abs(b - pose.phase) < Math.abs(a - pose.phase) ? b : a,
      );
      pose.phase += (to + LEAP_DRIFT * share - pose.phase) * Math.min(1, dt * SPLIT_PER_S);
      pose.stoop = LEAP_LEAN * (1 - share);
      pose.actWeight = Math.max(0, pose.actWeight - dt * FADE_IN_PER_S);
      arms(pose, share < 0.7 ? ARMS_UP : ARMS_OUT, 0.55 * bow, dt);
      return;
    }
    const timeS = lerp(JUMP_CLIP.off, JUMP_CLIP.touch, share);
    show(pose, timeS, easeIn(pose, dt));
    // The body already rises by itself.
    const rise =
      clipPlace(rig.clips, 'jump', timeS).y - clipPlace(rig.clips, 'jump', JUMP_CLIP.off).y;
    pose.y -= Math.max(0, rise) * rig.hipM * pose.scale * pose.actWeight;
    arms(pose, share < 0.62 ? ARMS_UP : ARMS_OUT, 0.9, dt);
  };

  const land = (pose: CrowdPose, { dt, speed }: JumpStep): boolean => {
    landS! += dt;
    pose.tuck = 0;
    pose.stoop *= Math.max(0, 1 - dt * ARMS_PER_S);
    const running = speed > LEAP_FROM_MPS;
    const at = landS! / (running ? LAND_RUNNING_S : LAND_S);
    const depth = clamp(fallMps / TAKE_OFF_MPS);
    const { touch, low, end } = JUMP_CLIP;
    const timeS = at < 0.3 ? lerp(touch, low, at / 0.3) : lerp(low, end, (at - 0.3) / 0.7);
    if (running) show(pose, low, RUN_LANDING_WEIGHT * depth * Math.sin(Math.PI * clamp(at)));
    else show(pose, timeS, depth * (1 - smooth((at - 0.6) / 0.4)));
    arms(pose, at < 0.5 ? ARMS_OUT : null, 0.6 * depth, dt);
    if (at < 1) return true;
    landS = null;
    return false;
  };

  const settle = (pose: CrowdPose, dt: number): void => {
    pose.tuck = 0;
    if (pose.stoop !== 0) pose.stoop = Math.abs(pose.stoop) < 0.005 ? 0 : pose.stoop * 0.8;
    if (pose.arms[0].weight > 0.01) arms(pose, null, 0, dt);
    else pose.arms[0].weight = pose.arms[1].weight = 0;
  };

  return {
    step(rig, pose, step) {
      const { dt, airborne, windup, vy, speed } = step;
      if (airborne) {
        if (!flying) {
          flying = true;
          leaping = crouchS === null && speed > LEAP_FROM_MPS;
        }
        crouchS = landS = null;
        fallMps = Math.max(0, -vy);
        fly(rig, pose, step);
        return true;
      }
      if (flying) {
        flying = false;
        if (fallMps > HARD_LANDING_MPS) landS = 0;
      }
      if (windup) {
        crouchS = (crouchS ?? 0) + dt;
        const down = smooth(crouchS / WINDUP_S);
        show(pose, lerp(JUMP_CLIP.stand, JUMP_CLIP.crouch, down), easeIn(pose, dt));
        arms(pose, ARMS_BACK, 0.9, dt * 1.5);
        return true;
      }
      crouchS = null;
      if (landS !== null) return land(pose, step);
      settle(pose, dt);
      return false;
    },
  };
}
