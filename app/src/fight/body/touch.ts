// Two bodies that really touch: a fist lands on the face and not beside it, a forearm meets the kick,
// hands hold on in the clinch, nothing goes through anybody. Limbs are led to the other body round
// the moment the recording lands. Pure.
import { rotate } from '../../render/avatars/crowd-math';
import { BONE } from '../../render/avatars/people-bones';
import { limbOf, type FightClips, type Limb } from '../clips';
import { ahead, type Fighter } from '../fighter';
import { SHOVE_F } from '../holds';
import { MOVES, type Level } from '../moves';
import { HIP_M } from '../strikes';
import { carried, ease, lead, LIMB, limbLength, near, type Body } from './skeleton';
import { aimOf, createBall, guardArm, headOf, keepOut } from './volumes';

/** A limb is led to its goal during this time before the blow and let go after it, s. */
const LEAD_S = { before: 0.1, hold: 0.02, after: 0.15 };
/** From the joint that is led to the skin it lands with, m. */
const END_M = { hand: 0.105, foot: 0.1, calf: 0.06 };
/** A blow that ends further than this from its goal is a miss and stays as recorded, m. */
const MISS_M = { from: 0.26, to: 0.46 };
const MOST_LEAN_M = 0.22;
/** How much the way a limb flies decides on which side it lands. */
const FLIGHT_SHARE = 0.8;

export interface Strike {
  limb: Limb;
  level: Level;
  aim: Level | 'head';
  /** Where from it comes to the body it lands on, length 1. */
  from: [number, number, number];
  /** Where the recording lands, in the ring. */
  x: number;
  y: number;
  z: number;
  /** How near the moment is, 0 … 1. */
  weight: number;
  index: number;
  /** It has hit or missed: from here on the limb swings on by itself. */
  landed: boolean;
}

/** The blows of a move that land about now: the legs of a spin come one after the other. */
export function strikesOf(clips: FightClips, fighter: Fighter): Strike[] {
  if (fighter.phase !== 'attack' || !fighter.move) return [];
  const move = MOVES[fighter.move];
  const mirrored = move.mirrored ?? false;
  const [sin, cos] = ahead(fighter.yaw);
  return clips.clips[move.clip].strikes.flatMap((strike, index) => {
    const after = fighter.clipS - strike.timeS;
    const weight =
      after < 0
        ? ease((after + LEAD_S.before) / LEAD_S.before)
        : 1 - ease((after - LEAD_S.hold) / LEAD_S.after);
    if (weight <= 0) return [];
    const side = strike.place[0] * HIP_M * (mirrored ? -1 : 1);
    const along = strike.place[2] * HIP_M;
    return {
      limb: limbOf(strike, mirrored),
      level: move.blows[index]!.level,
      aim: move.blows[index]!.aim ?? move.blows[index]!.level,
      from: comesFrom(strike.speed, mirrored, sin, cos),
      x: fighter.x + along * sin + side * cos,
      y: strike.place[1] * HIP_M,
      z: fighter.z + along * cos - side * sin,
      weight,
      index,
      landed: fighter.spent > index,
    };
  });
}

/** Against its flight, and from the one who strikes: nobody hits a nape from the front. */
function comesFrom(
  speed: readonly number[],
  mirrored: boolean,
  sin: number,
  cos: number,
): [number, number, number] {
  const fast = Math.hypot(speed[0]!, speed[1]!, speed[2]!) || 1;
  const side = ((mirrored ? 1 : -1) * speed[0]! * FLIGHT_SHARE) / fast;
  const up = (-speed[1]! * FLIGHT_SHARE) / fast;
  const back = (-Math.abs(speed[2]!) * FLIGHT_SHARE) / fast - 0.5;
  const size = Math.hypot(side, up, back);
  return [(back * sin + side * cos) / size, up / size, (back * cos - side * sin) / size];
}

const END_JOINT: Record<Limb, number> = {
  hand_l: BONE.hand_l,
  hand_r: BONE.hand_r,
  foot_l: BONE.foot_l,
  foot_r: BONE.foot_r,
  calf_l: BONE.calf_l,
  calf_r: BONE.calf_r,
};

const goal = createBall();
const point = new Float64Array(3);
const front = new Float64Array(3);

/** Leads an arm or a leg, with the knees and elbows where a person has them. */
function reachFor(
  body: Body,
  limb: 'arm' | 'leg',
  side: 'l' | 'r',
  yaw: number,
  x: number,
  y: number,
  z: number,
): void {
  const [sin, cos] = ahead(yaw);
  const out = side === 'l' ? 0.45 : -0.45;
  const top = LIMB[`${limb}_${side}`];
  if (limb === 'leg') {
    rotate(body.turn, top * 4, 0, 0, 1, front, 0);
    lead(body, top, x, y, z, front[0]!, front[1]!, front[2]!, true);
    carried(body, top + 3);
  } else lead(body, top, x, y, z, cos * out, -1, -sin * out, true);
}

/** What leads one limb: the blow it is in, and what is left of the last one. */
export interface Lead {
  key: string;
  /** How far the recording is from where the blow lands. */
  off: Float64Array;
  last: Float64Array;
  rest: Float64Array;
  /** How much of it is already inside the other body before the blow lands. */
  deep: Float64Array;
}
export const createLead = (): Lead => ({
  key: '',
  off: new Float64Array(3),
  last: new Float64Array(3),
  rest: new Float64Array(3),
  deep: new Float64Array(3),
});
export const LIMBS = ['hand_l', 'hand_r', 'foot_l', 'foot_r'] as const;
const REST_RATE = 15;

/** Where the blow would land on the body of `to`, and how far the limb of `by` is from it. */
export function aimAt(
  strike: Strike,
  by: Body,
  to: Body,
  guarded: boolean,
  { off, deep }: Lead,
  contact: Float64Array,
): void {
  const end = END_JOINT[strike.limb] * 3;
  aimOf(to, strike.limb, strike.aim, guarded, strike.x, strike.z, goal);
  const r = goal[3]! + END_M[strike.limb.slice(0, -2) as keyof typeof END_M];
  const miss = Math.hypot(strike.x - goal[0]!, strike.y - goal[1]!, strike.z - goal[2]!) - r;
  const close = 1 - ease((miss - MISS_M.from) / (MISS_M.to - MISS_M.from));
  let inside = 0;
  for (let k = 0; k < 3; k++) {
    contact[k] = goal[k]! + strike.from[k]! * goal[3]!;
    off[k] = (goal[k]! + strike.from[k]! * r - by.place[end + k]!) * close;
    inside += off[k]! * strike.from[k]!;
  }
  for (let k = 0; k < 3; k++) deep[k] = Math.max(0, inside) * strike.from[k]!;
}

/**
 * Leads a limb of `by` to the blow it is in. Once that has landed the limb swings on as recorded: it
 * does not stick to somebody who flies away. Returns how far the body has to lean for it.
 */
export function leadLimb(
  limb: (typeof LIMBS)[number],
  strike: Strike | undefined,
  state: Lead,
  by: Body,
  fighter: Fighter,
  dt: number,
): number {
  const key = strike ? `${fighter.acts}:${strike.index}` : '';
  if (key !== state.key) state.rest.set(state.last);
  state.key = key;
  const weight = strike?.weight ?? 0;
  const early = strike && !strike.landed ? 1 - weight : 0;
  const fade = Math.exp(-REST_RATE * dt);
  const end = END_JOINT[limb] * 3;
  let size = 0;
  for (let k = 0; k < 3; k++) {
    state.rest[k]! *= fade;
    state.last[k] = state.off[k]! * weight + state.deep[k]! * early + state.rest[k]! * (1 - weight);
    size += Math.abs(state.last[k]!);
    point[k] = by.place[end + k]! + state.last[k]!;
  }
  if (size < 1e-3) return 0;
  const [kind, side] = limb.split('_') as ['hand' | 'foot', 'l' | 'r'];
  const top = LIMB[`${kind === 'hand' ? 'arm' : 'leg'}_${side}`];
  const at = top * 3;
  const want = Math.hypot(
    point[0]! - by.place[at]!,
    point[1]! - by.place[at + 1]!,
    point[2]! - by.place[at + 2]!,
  );
  const short = want - limbLength(by, top) * 0.97;
  reachFor(by, kind === 'hand' ? 'arm' : 'leg', side, fighter.yaw, point[0]!, point[1]!, point[2]!);
  return Math.max(0, Math.min(MOST_LEAN_M, short * 1.2));
}

/** Fists before the face, or lower before the ribs; the arm that meets a blow goes to it. */
export function holdGuard(
  body: Body,
  yaw: number,
  weight: number,
  low: number,
  met: { limb: Limb; weight: number; at: Float64Array } | null,
): void {
  if (weight < 0.01) return;
  const [sin, cos] = ahead(yaw);
  headOf(body, goal);
  for (const side of ['l', 'r'] as const) {
    const hand = BONE[`hand_${side}`] * 3;
    const out = side === 'l' ? 0.085 : -0.085;
    const front = 0.155 + low * 0.06;
    let x = goal[0]! + sin * front + cos * out;
    let y = goal[1]! - 0.075 - low * 0.26;
    let z = goal[2]! + cos * front - sin * out;
    if (met && guardArm(met.limb) === BONE[`lowerarm_${side}`]) {
      // The forearm stands across the way of the blow, a little above the point it meets.
      x += (met.at[0]! - sin * 0.02 - x) * met.weight;
      y += (met.at[1]! + 0.1 - y) * met.weight;
      z += (met.at[2]! - cos * 0.02 - z) * met.weight;
    }
    const { place } = body;
    reachFor(
      body,
      'arm',
      side,
      yaw,
      place[hand]! + (x - place[hand]!) * weight,
      place[hand + 1]! + (y - place[hand + 1]!) * weight,
      place[hand + 2]! + (z - place[hand + 2]!) * weight,
    );
  }
}

/** The hands of the clinch: on the nape, then on the chest for the shove; the held one holds on too. */
export function clinch(
  holder: Body,
  held: Body,
  by: Fighter,
  grip: number,
  heldGrip: number,
): void {
  const [sin, cos] = ahead(by.yaw);
  const shove = ease((by.frames - SHOVE_F + 14) / 12) * (by.phase === 'hold' ? 1 : 0);
  for (const side of ['l', 'r'] as const) {
    const out = side === 'l' ? 1 : -1;
    const neck = BONE.neck_01 * 3;
    const chest = BONE.spine_03 * 3;
    const on = (k: number, napeM: number, chestM: number): number =>
      held.place[neck + k]! +
      napeM +
      (held.place[chest + k]! + chestM - held.place[neck + k]! - napeM) * shove;
    const x = on(0, sin * 0.03 + cos * out * 0.1, -sin * 0.2 + cos * out * 0.11);
    const y = on(1, 0.05, 0.06);
    const z = on(2, cos * 0.03 - sin * out * 0.1, -cos * 0.2 - sin * out * 0.11);
    const hand = BONE[`hand_${side}`] * 3;
    const go = (k: number, to: number): number =>
      holder.place[hand + k]! + (to - holder.place[hand + k]!) * grip;
    reachFor(holder, 'arm', side, by.yaw, go(0, x), go(1, y), go(2, z));
  }
  if (heldGrip < 0.01) return;
  for (const side of ['l', 'r'] as const) {
    // They face each other: the left hand takes the right arm.
    const arm = BONE[side === 'l' ? 'lowerarm_r' : 'lowerarm_l'] * 3;
    const hand = BONE[`hand_${side}`] * 3;
    const go = (k: number, more: number): number => {
      const to = holder.place[arm + k]! * 0.55 + holder.place[arm + 3 + k]! * 0.45 + more;
      return held.place[hand + k]! + (to - held.place[hand + k]!) * heldGrip;
    };
    reachFor(
      held,
      'arm',
      side,
      by.yaw + Math.PI,
      go(0, sin * 0.05),
      go(1, 0.06),
      go(2, cos * 0.05),
    );
  }
}

const HANDS = [
  ['arm', 'l', BONE.hand_l, 0.09],
  ['arm', 'r', BONE.hand_r, 0.09],
  ['leg', 'l', BONE.foot_l, 0.07],
  ['leg', 'r', BONE.foot_r, 0.07],
] as const;

/** How far a limb gives way to the other body at most, m, and how soon, 1/s. */
const MOST_GIVE_M = 0.16;
const GIVE_RATE = 32;
export const GIVES = HANDS.length * 3;

/** Hands and feet of `body` stay outside the other one; `given` keeps how far each has given way. */
export function stayOutside(
  body: Body,
  yaw: number,
  other: Body,
  solid: boolean,
  given: Float64Array,
  dt: number,
): void {
  HANDS.forEach(([limb, side, joint, radius], i) => {
    const { place } = body;
    for (let k = 0; k < 3; k++) point[k] = place[joint * 3 + k]!;
    if (solid) keepOut(other, point, radius);
    let size = 0;
    for (let k = 0; k < 3; k++) {
      point[k]! -= place[joint * 3 + k]!;
      size += point[k]! * point[k]!;
    }
    const share = Math.min(1, MOST_GIVE_M / (Math.sqrt(size) || 1));
    let left = 0;
    for (let k = 0; k < 3; k++) {
      const at = i * 3 + k;
      given[at] = near(given[at]!, point[k]! * share, GIVE_RATE, dt);
      left += Math.abs(given[at]!);
      point[k] = place[joint * 3 + k]! + given[at]!;
    }
    if (left > 1e-3) reachFor(body, limb, side, yaw, point[0]!, point[1]!, point[2]!);
  });
}
