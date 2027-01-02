// The feet stay where they stand. Each one is locked to the floor by its ball until the body has
// gone too far from it, then it takes a step to where the body will be; the heel lifts and the hips
// follow. In a kick, a fall or a way up the recording has the foot, and gives it back without a jerk.
// Pure.
import { rotate } from '../../render/avatars/crowd-math';
import { BONE } from '../../render/avatars/people-bones';
import { bend, carried, ease, lead, LIMB, limbLength, near, shift, type Body } from './skeleton';

/** How far a foot may stay behind the body, m: at rest, on the move, at the very most. */
const LAZY_M = { still: 0.15, moving: 0.2, most: 0.5 };
/** After this long at rest the feet tidy themselves up, s and m. */
const TIDY = { afterS: 0.45, overM: 0.07 };
const MOVING_M_S = 0.35;
/** A step takes this long, s: the shortest, for every metre, the longest. */
const STEP_S = { least: 0.15, perM: 0.22, most: 0.27 };
/** A step is laid out ahead of a moving body by this much time, s, and no further than that, m. */
const AHEAD = { s: 0.13, mostM: 0.3 };
/** The sole rises by this much, m, and by this share of the step. */
const LIFT = { leastM: 0.025, share: 0.14 };
/** How soon a foot in the air forgets where it was, 1/s. */
const FORGET = 11;
/** The hips go along with the feet by this share of how far those are behind. */
const HIPS_SHARE = 0.38;
const HIPS_RATE = 16;
const DROP_RATE = 22;
/** A leg is never quite straight. */
const STRAIGHT = 0.985;
const MOST_HEEL = 0.85;
/** How flat a sole lies that the recording holds askew, 0 … 1. */
const FLAT = 0.8;
/** The joints never come nearer to the floor than this, m: there is a foot round them. */
const LEAST_M = { ball: 0.025, ankle: 0.05 };

const SIDES = [
  { foot: BONE.foot_l, ball: BONE.ball_l, top: LIMB.leg_l },
  { foot: BONE.foot_r, ball: BONE.ball_r, top: LIMB.leg_r },
] as const;

interface Foot {
  mode: 'free' | 'planted' | 'stepping';
  x: number;
  y: number;
  z: number;
  fromX: number;
  fromZ: number;
  /** Seconds into the step and how long it takes. */
  s: number;
  lastsS: number;
  /** Whether the recording wants it on the floor. */
  stands: boolean;
  heel: number;
  /** How much of the recorded tilt of the sole is taken out, 0 … 1. */
  flat: number;
}

export interface Ground {
  /** Whether each foot stands in the recording. */
  stands: readonly [boolean, boolean];
  /** On the feet at all; else the recording has both. */
  rooted: boolean;
  /** How the whole body moves, m/s. */
  vx: number;
  vz: number;
  /** Lean of the whole body, m: to reach something. */
  leanX: number;
  leanZ: number;
  /** Lower hips, m. */
  dip: number;
}

export interface Feet {
  step(body: Body, ground: Ground, dt: number, onStep: (speed: number) => void): void;
  /** Where the ball of a foot is, for whoever draws it. */
  readonly feet: readonly [Readonly<Foot>, Readonly<Foot>];
  reset(): void;
}

const v = new Float64Array(3);

export function createFeet(): Feet {
  const make = (): Foot => ({
    mode: 'free', x: 0, y: 0, z: 0, fromX: 0, fromZ: 0, s: 0, lastsS: 0, stands: true, heel: 0,
    flat: FLAT,
  }); // prettier-ignore
  const feet = [make(), make()] as const;
  const home = new Float64Array(6);
  let fresh = true;
  let hipsX = 0;
  let hipsZ = 0;
  let drop = 0;
  let stillS = 0;

  const behind = (i: number): number =>
    Math.hypot(home[i * 3]! - feet[i]!.x, home[i * 3 + 2]! - feet[i]!.z);

  const begin = (i: 0 | 1): void => {
    const foot = feet[i];
    foot.mode = 'stepping';
    foot.fromX = foot.x;
    foot.fromZ = foot.z;
    foot.s = 0;
    foot.lastsS = Math.min(STEP_S.most, STEP_S.least + STEP_S.perM * behind(i));
  };

  /** Which foot goes next: the one the body moves towards, else the one that is further off. */
  const choose = (vx: number, vz: number, speed: number): void => {
    const limit =
      speed > MOVING_M_S ? LAZY_M.moving : stillS > TIDY.afterS ? TIDY.overM : LAZY_M.still;
    const wants = ([0, 1] as const).filter(
      i => feet[i].mode === 'planted' && feet[i].stands && behind(i) > limit,
    );
    if (!wants.length) return;
    const other = feet.some(foot => foot.mode === 'stepping');
    const front = (i: number): number =>
      speed > MOVING_M_S ? feet[i]!.x * vx + feet[i]!.z * vz : behind(i);
    const next = wants.length > 1 && front(wants[1]!) > front(wants[0]!) ? wants[1]! : wants[0]!;
    if (!other) begin(next);
    else if (behind(next) > LAZY_M.most) begin(next);
  };

  const move = (
    i: 0 | 1,
    body: Body,
    { vx, vz, rooted, stands }: Ground,
    dt: number,
    onStep: (speed: number) => void,
  ): void => {
    const foot = feet[i];
    const rest = body.bones.restPlace[SIDES[i].ball * 3 + 1]!;
    const hx = home[i * 3]!,
      hy = home[i * 3 + 1]!,
      hz = home[i * 3 + 2]!;
    foot.stands = rooted && stands[i];
    if (foot.mode === 'free') {
      // Its difference to the recording fades; once the recording puts it down it stays there.
      const keep = Math.exp(-FORGET * dt);
      foot.x = hx + foot.fromX * keep;
      foot.z = hz + foot.fromZ * keep;
      // A recording may land lower than this floor.
      foot.y = Math.max(LEAST_M.ball, hy + (foot.y - foot.s) * keep);
      foot.fromX *= keep;
      foot.fromZ *= keep;
      foot.s = hy;
      if (foot.stands && foot.y < rest + 0.05) {
        foot.mode = 'planted';
        onStep(Math.hypot(vx, vz));
      }
      return;
    }
    if (!foot.stands) {
      foot.mode = 'free';
      foot.fromX = foot.x - hx;
      foot.fromZ = foot.z - hz;
      foot.s = hy;
      return;
    }
    if (foot.mode === 'planted') {
      foot.y = near(foot.y, rest, 25, dt);
      return;
    }
    foot.s += dt;
    const left = Math.max(0, foot.lastsS - foot.s);
    const speed = Math.hypot(vx, vz) || 1;
    const lay = Math.min(AHEAD.mostM / speed, left + AHEAD.s);
    const u = ease(foot.s / foot.lastsS);
    const gx = hx + vx * lay;
    const gz = hz + vz * lay;
    const long = Math.hypot(gx - foot.fromX, gz - foot.fromZ);
    foot.x = foot.fromX + (gx - foot.fromX) * u;
    foot.z = foot.fromZ + (gz - foot.fromZ) * u;
    const lift =
      (LIFT.leastM + LIFT.share * Math.min(0.5, long)) *
      Math.sin(Math.PI * Math.min(1, foot.s / foot.lastsS));
    foot.y = rest + lift;
    if (left > 0) return;
    foot.mode = 'planted';
    foot.y = rest;
    onStep(Math.hypot(vx, vz));
  };

  /** The heel rises and the toes stay until the leg is long enough. */
  const stretch = (body: Body, i: 0 | 1, dt: number): void => {
    const { foot, ball, top } = SIDES[i];
    const state = feet[i];
    const { place, turn, bones } = body;
    const long = limbLength(body, top) * STRAIGHT;
    const hip = top * 3;
    const at = ball * 3;
    const ankle = (): number => {
      rotate(turn, foot * 4, bones.local[at]!, bones.local[at + 1]!, bones.local[at + 2]!, v, 0);
      return Math.hypot(
        state.x - v[0]! - place[hip]!,
        state.y - v[1]! - place[hip + 1]!,
        state.z - v[2]! - place[hip + 2]!,
      );
    };
    const grounded = state.mode !== 'free';
    // The sole lies down: recordings rock on their feet more than locked feet can.
    state.flat = near(state.flat, grounded ? FLAT : 0, 15, dt);
    if (state.flat > 0.01) {
      rotate(turn, foot * 4, 0, 1, 0, v, 0);
      // Only what a planted foot could be out by, not a foot that kicks.
      const tilt = state.flat * Math.max(0, v[1]!);
      bend(turn, foot, -v[2]! * tilt, 0, v[0]! * tilt);
    }
    let goal = 0;
    if (grounded && ankle() > long) goal = Math.min(MOST_HEEL, (ankle() - long) * 7);
    if (state.mode === 'stepping')
      goal = Math.max(goal, 0.35 * Math.sin(Math.PI * Math.min(1, state.s / state.lastsS)));
    state.heel = near(state.heel, goal, 24, dt);
    if (state.heel > 1e-3) {
      // About the axis across the foot: sole down, heel up.
      const fx = place[at]! - place[foot * 3]!;
      const fz = place[at + 2]! - place[foot * 3 + 2]!;
      const k = state.heel / (Math.hypot(fx, fz) || 1);
      bend(turn, foot, fz * k, 0, -fx * k);
    }
    ankle();
    const tx = state.x - v[0]!,
      ty = Math.max(LEAST_M.ankle, state.y - v[1]!),
      tz = state.z - v[2]!;
    // A straight knee bends to the front of the thigh.
    rotate(turn, top * 4, 0, 0, 1, v, 0);
    lead(body, top, tx, ty, tz, v[0]!, v[1]!, v[2]!, false);
    carried(body, ball);
  };

  /** How much lower the hips must be for both legs to reach, m. */
  const tooHigh = (body: Body): number => {
    let most = 0;
    for (const i of [0, 1] as const) {
      const state = feet[i];
      if (state.mode === 'free') continue;
      const { foot, ball, top } = SIDES[i];
      const { place } = body;
      // The ankle with its heel up as far as it may go.
      const ax = state.x - (place[ball * 3]! - place[foot * 3]!) * 0.7;
      const az = state.z - (place[ball * 3 + 2]! - place[foot * 3 + 2]!) * 0.7;
      const ay = state.y + 0.13;
      const long = limbLength(body, top) * STRAIGHT;
      const flat = Math.hypot(ax - place[top * 3]!, az - place[top * 3 + 2]!);
      const high = Math.sqrt(Math.max(0.04, long * long - flat * flat));
      most = Math.max(most, place[top * 3 + 1]! - ay - high);
    }
    return Math.min(0.4, most);
  };

  return {
    feet,
    reset() {
      fresh = true;
    },
    step(body, ground, dt, onStep) {
      const { place } = body;
      for (const i of [0, 1] as const)
        for (let k = 0; k < 3; k++) home[i * 3 + k] = place[SIDES[i].ball * 3 + k]!;
      if (fresh) {
        feet.forEach((foot, i) => {
          Object.assign(foot, make(), { x: home[i * 3], y: home[i * 3 + 1], z: home[i * 3 + 2] });
          foot.s = foot.y;
        });
        hipsX = hipsZ = drop = 0;
        fresh = false;
      }
      const speed = Math.hypot(ground.vx, ground.vz);
      stillS = speed > MOVING_M_S ? 0 : stillS + dt;
      for (const i of [0, 1] as const) move(i, body, ground, dt, onStep);
      if (ground.rooted) choose(ground.vx, ground.vz, speed);
      let x = 0;
      let z = 0;
      feet.forEach((foot, i) => {
        if (foot.mode === 'free') return;
        x += (foot.x - home[i * 3]!) / 2;
        z += (foot.z - home[i * 3 + 2]!) / 2;
      });
      hipsX = near(hipsX, x * HIPS_SHARE + ground.leanX, HIPS_RATE, dt);
      hipsZ = near(hipsZ, z * HIPS_SHARE + ground.leanZ, HIPS_RATE, dt);
      shift(body, hipsX, -ground.dip, hipsZ);
      drop = near(drop, Math.max(0, tooHigh(body)), DROP_RATE, dt);
      shift(body, 0, -drop, 0);
      for (const i of [0, 1] as const) stretch(body, i, dt);
    },
  };
}
