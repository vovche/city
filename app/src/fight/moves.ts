// What a fighter can do in the arena: which recording it plays, when it lands and what it does to
// the other one. Times of `fromS`, `toS` are those of the recording, frames are 1/60 s. Pure.
import type { FightClipName } from './clips';

export type Button = 'lp' | 'rp' | 'lk' | 'rk' | 'hold';
/** High goes over a crouched head; low goes under a standing guard; mid breaks a crouched one. */
export type Level = 'high' | 'mid' | 'low';
export type Effect =
  /** Reels where they stand. */
  | 'reel'
  /** Goes up into the air, where more blows can reach. */
  | 'launch'
  /** Falls on the back. */
  | 'fall'
  /** Spins round and falls on the face. */
  | 'spin';

export interface Blow {
  level: Level;
  damage: number;
  effect: Effect;
  /** How long the other one cannot act after it landed or was blocked, frames. */
  stunF: number;
  guardF: number;
  /** How fast the other one is pushed away, m/s. */
  push: number;
  heavy?: boolean;
  /** Where it lands, when that is not where such a level usually does. */
  aim?: 'head';
}

export interface Move {
  clip: FightClipName;
  mirrored?: boolean;
  fromS: number;
  toS: number;
  rate: number;
  /** Done with a leg. */
  kick?: boolean;
  /** A wide wind-up needs this much room before the blow comes, m. */
  roomM?: number;
  /** One per strike of the recording. */
  blows: Blow[];
  /** What the next button turns into, from which time of the recording. */
  chain?: Partial<Record<Button, MoveId>>;
  chainS?: number;
  /** Name for the list of moves. */
  name: string;
}

const blow = (
  level: Level,
  damage: number,
  stunF: number,
  guardF: number,
  push: number,
  effect: Effect = 'reel',
): Blow => ({ level, damage, effect, stunF, guardF, push, heavy: damage >= 14 });

const MOVE_TABLE = {
  jab: {
    name: 'Джеб',
    clip: 'jab',
    fromS: 0.12,
    toS: 0.42,
    rate: 1.15,
    blows: [blow('high', 6, 20, 12, 0.9)],
    chain: { rp: 'cross', lp: 'body_lead', rk: 'front_kick' },
    chainS: 0.36,
  },
  cross: {
    name: 'Крос',
    clip: 'cross',
    fromS: 0,
    toS: 0.5,
    rate: 1,
    blows: [blow('high', 9, 23, 13, 1.5)],
    chain: { lp: 'body_lead', rp: 'hook', rk: 'roundhouse', lk: 'side_kick' },
    chainS: 0.27,
  },
  body_lead: {
    name: 'Лівий у корпус',
    clip: 'body_lead',
    fromS: 0.04,
    toS: 0.4,
    rate: 1.1,
    blows: [blow('mid', 9, 22, 13, 1)],
    chain: { rp: 'body_rear', rk: 'low_kick' },
    chainS: 0.33,
  },
  body_rear: {
    name: 'Правий у корпус',
    clip: 'body_rear',
    fromS: 0,
    toS: 0.44,
    rate: 1,
    blows: [blow('mid', 11, 25, 14, 1.8)],
    chain: { lp: 'hook', lk: 'side_kick' },
    chainS: 0.26,
  },
  hook: {
    name: 'Боковий',
    clip: 'hook',
    fromS: 0.02,
    toS: 0.62,
    rate: 1.05,
    blows: [blow('high', 17, 32, 15, 2.6)],
    chain: { rk: 'tornado' },
    chainS: 0.4,
  },
  uppercut: {
    name: 'Аперкот',
    clip: 'uppercut',
    fromS: 0.13,
    toS: 0.74,
    rate: 1.2,
    blows: [{ ...blow('mid', 15, 30, 12, 2.3, 'launch'), aim: 'head' }],
  },
  front_kick: {
    name: 'Прямий ногою',
    clip: 'front_kick',
    kick: true,
    fromS: 0.2,
    toS: 0.92,
    rate: 1.35,
    blows: [blow('mid', 13, 26, 16, 3)],
    chain: { lk: 'side_kick' },
    chainS: 0.74,
  },
  step_kick: {
    name: 'Таран ногою',
    clip: 'step_kick',
    kick: true,
    fromS: 0.16,
    toS: 1.02,
    rate: 1.25,
    blows: [blow('mid', 21, 30, 18, 4.6, 'fall')],
  },
  roundhouse: {
    name: 'Маваші в голову',
    clip: 'roundhouse',
    kick: true,
    fromS: 0.2,
    toS: 1.04,
    rate: 1.25,
    blows: [blow('high', 20, 34, 17, 3.2, 'spin')],
  },
  side_kick: {
    name: 'Боковий ногою',
    clip: 'side_kick',
    kick: true,
    fromS: 0.08,
    toS: 0.94,
    rate: 1.25,
    blows: [blow('mid', 16, 27, 17, 4)],
  },
  low_kick: {
    name: 'Лоу-кік',
    clip: 'low_kick',
    kick: true,
    fromS: 0.02,
    toS: 0.64,
    rate: 1.1,
    blows: [blow('low', 8, 20, 10, 0.8)],
    chain: { rp: 'hook', lp: 'jab' },
    chainS: 0.42,
  },
  sweep: {
    name: 'Підсічка',
    clip: 'low_kick',
    kick: true,
    mirrored: true,
    fromS: 0,
    toS: 0.67,
    rate: 0.85,
    blows: [blow('low', 12, 30, 8, 0.7, 'fall')],
  },
  tornado: {
    name: 'Вертушка',
    clip: 'tornado',
    kick: true,
    fromS: 0.1,
    toS: 1.02,
    rate: 1.05,
    blows: [blow('high', 10, 24, 14, 1.4), blow('high', 20, 34, 18, 3.4, 'spin')],
    roomM: 1.12,
  },
} satisfies Record<string, Move>;

export type MoveId =
  | 'jab'
  | 'cross'
  | 'body_lead'
  | 'body_rear'
  | 'hook'
  | 'uppercut'
  | 'front_kick'
  | 'step_kick'
  | 'roundhouse'
  | 'side_kick'
  | 'low_kick'
  | 'sweep'
  | 'tornado';
export const MOVES: Record<MoveId, Move> = MOVE_TABLE;

/** What the other keys do to a button. */
export interface Stance {
  forward: number;
  low: boolean;
  dashing: boolean;
}

export function moveFor(button: Exclude<Button, 'hold'>, stance: Stance): MoveId {
  const { forward, low, dashing } = stance;
  switch (button) {
    case 'lp':
      return low ? 'body_lead' : 'jab';
    case 'rp':
      if (low) return 'uppercut';
      return dashing || forward > 0 ? 'hook' : 'cross';
    case 'lk':
      return low ? 'sweep' : 'side_kick';
    case 'rk':
      if (low) return 'low_kick';
      if (dashing) return 'step_kick';
      if (forward > 0) return 'roundhouse';
      return forward < 0 ? 'tornado' : 'front_kick';
  }
}
