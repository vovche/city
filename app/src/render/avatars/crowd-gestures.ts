// Arm and head poses of the crowd: how things are held and what hands do while people stand or talk.
// Directions are in body space (+z ahead, x outwards from the body on either side).
import { BONE } from './people-bones';
import type { ArmPose, CrowdPose } from './crowd-pose';
import type { Habit } from '../pedestrian-traits';

type Direction = readonly [number, number, number];
interface Hold {
  upper: Direction;
  lower: Direction;
  weight: number;
}

const LEFT = 0;
const RIGHT = 1;

/** The hand that carries, how it does it, and where the eyes go, rad. */
interface HabitPose {
  hand: 0 | 1;
  hold: Hold;
  lookDown?: number;
}
const HABIT_POSES: Partial<Record<Habit, HabitPose>> = {
  phone: {
    hand: RIGHT,
    hold: { upper: [0.12, -0.9, 0.3], lower: [-0.42, 0.42, 0.8], weight: 1 },
    lookDown: 0.42,
  },
  call: {
    hand: RIGHT,
    hold: { upper: [0.5, -0.6, 0.22], lower: [-0.6, 0.88, -0.2], weight: 1 },
  },
  bag: { hand: LEFT, hold: { upper: [0.16, -0.98, 0], lower: [0.06, -1, 0.04], weight: 0.8 } },
  handbag: {
    hand: LEFT,
    hold: { upper: [0.14, -0.95, 0.05], lower: [0.05, -0.97, 0.22], weight: 0.8 },
  },
  groceries: {
    hand: LEFT,
    hold: { upper: [0.14, -0.94, 0.2], lower: [-0.42, 0.12, 0.9], weight: 1 },
  },
  bouquet: {
    hand: RIGHT,
    hold: { upper: [0.14, -0.92, 0.26], lower: [-0.35, 0.22, 0.9], weight: 1 },
  },
  iceCream: {
    hand: RIGHT,
    hold: { upper: [0.12, -0.86, 0.4], lower: [-0.4, 0.62, 0.62], weight: 1 },
  },
  balloon: {
    hand: LEFT,
    hold: { upper: [0.16, -0.86, 0.36], lower: [0.05, 0.42, 0.88], weight: 1 },
  },
  ball: { hand: LEFT, hold: { upper: [0.42, -0.9, 0.04], lower: [-0.02, -0.75, 0.62], weight: 1 } },
  cane: {
    hand: RIGHT,
    hold: { upper: [0.12, -0.96, 0.16], lower: [0.05, -0.84, 0.5], weight: 0.85 },
  },
  dog: { hand: LEFT, hold: { upper: [0.16, -0.93, 0.2], lower: [0.02, -0.28, 0.95], weight: 0.9 } },
  umbrella: {
    hand: RIGHT,
    hold: { upper: [0.12, -0.88, 0.34], lower: [-0.18, 0.72, 0.62], weight: 1 },
  },
};
const WAVE: Hold = { upper: [0.82, 0.12, 0.3], lower: [0.3, 0.95, 0.15], weight: 1 };
const STARTLED: Hold = { upper: [0.6, -0.35, 0.6], lower: [0.1, 0.8, 0.6], weight: 0.85 };
const TALK: Hold = { upper: [0.18, -0.93, 0.22], lower: [0.05, 0.1, 0.95], weight: 0.9 };
const WAVE_RATE = 9;
const TALK_RATE = 2.3;
/** How fast an arm takes a new pose. */
const EASE_PER_S = 7;

function ease(arm: ArmPose, hold: Hold | null, sway: number, share: number): void {
  const goal = hold ? hold.weight : 0;
  // An arm that hangs free takes the new direction at once, so it never sweeps through the body.
  const move = arm.weight < 0.05 ? 1 : share;
  arm.weight += (goal - arm.weight) * share;
  if (!hold) return;
  for (let k = 0; k < 3; k++) {
    arm.upper[k]! += (hold.upper[k]! - arm.upper[k]!) * move;
    arm.lower[k]! += (hold.lower[k]! + (k === 0 ? sway : 0) - arm.lower[k]!) * move;
  }
}

export interface Doing {
  habit: Habit;
  waving: boolean;
  startled: boolean;
  talking: boolean;
  /** Knocked down people let their arms go. */
  down: boolean;
  timeS: number;
}

/** Moves the arms of `pose` towards what the person does now. */
export function gesture(pose: CrowdPose, doing: Doing, dt: number): void {
  const { habit, waving, startled, talking, down, timeS } = doing;
  const held = down ? undefined : HABIT_POSES[habit];
  const share = Math.min(1, dt * EASE_PER_S);
  const free = held?.hand === RIGHT ? LEFT : RIGHT;
  for (const side of [LEFT, RIGHT]) {
    const arm = pose.arms[side as 0 | 1];
    if (held && side === held.hand) ease(arm, held.hold, 0, share);
    else if (down) ease(arm, null, 0, share);
    else if (startled) ease(arm, STARTLED, 0, Math.min(1, share * 2));
    else if (waving && side === free)
      ease(arm, WAVE, 0.5 * Math.sin(timeS * WAVE_RATE), Math.min(1, share * 2));
    else if (talking && side === free && Math.sin(timeS * 0.7) > -0.2)
      ease(arm, TALK, 0.35 * Math.sin(timeS * TALK_RATE), share);
    else ease(arm, null, 0, share);
  }
  pose.holds[0] = held?.hand === LEFT ? BONE.hand_l : BONE.hand_r;
  pose.holds[1] = held?.hand === LEFT ? BONE.hand_r : BONE.hand_l;
}

export const lookDownOf = (habit: Habit): number => HABIT_POSES[habit]?.lookDown ?? 0;
