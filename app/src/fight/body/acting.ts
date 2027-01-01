// Which recording a fighter plays at this moment and how soon it takes over from the last one. Pure.
import type { FightClipName } from '../clips';
import type { Fighter } from '../fighter';
import { FRAME_S } from '../fighter';
import { KNEES_F } from '../holds';
import { MOVES } from '../moves';

export interface Part {
  clip: FightClipName;
  timeS: number;
  mirrored: boolean;
  /** How long the last move needs to settle into this one, s. */
  settleS: number;
}

/** What made a fighter reel. */
export type Hurt = 'head' | 'dazed' | 'trunk' | 'leg';

const KNEE = { leadF: 17, strikeS: 0.3, lastS: 0.6 };
/** Parts of the recordings a hurt body goes through, s: first, worst, last. */
const GUT = { from: 0.15, rate: 0.9 };
const SWAY = { from: 0.14, rate: 1.05 };
const HELD_S = { from: 0.5, rate: 0.45 };
const SALUTE_S = 3.2;
const BEATEN_RATE = 0.35;

export function partOf(fighter: Fighter, hurt: Hurt, clockS: number): Part {
  const seconds = fighter.frames * FRAME_S;
  const part = (clip: FightClipName, timeS: number, settleS: number, mirrored = false): Part => ({
    clip,
    timeS,
    mirrored,
    settleS,
  });
  switch (fighter.phase) {
    case 'attack': {
      const move = MOVES[fighter.move!];
      return part(move.clip, fighter.clipS, 0.2, move.mirrored);
    }
    case 'reel':
      if (hurt === 'trunk') return part('gut', GUT.from + seconds * GUT.rate, 0.2);
      if (hurt === 'dazed') return part('sway', SWAY.from + seconds * SWAY.rate, 0.22);
      return part('stance', clockS, 0.25);
    case 'air':
    case 'down':
    case 'out':
      return part(
        fighter.prone ? 'fall_front' : 'fall_back',
        fighter.clipS,
        fighter.prone ? 0.3 : 0.26,
      );
    case 'rise':
      return part(fighter.prone ? 'rise_front' : 'rise_back', fighter.clipS, 0.4);
    case 'hold': {
      const next = KNEES_F.find(
        at => fighter.frames >= at - KNEE.leadF && fighter.frames <= at + KNEE.leadF,
      );
      if (next === undefined) return part('stance', clockS, 0.3);
      return part('knee', KNEE.strikeS + (fighter.frames - next) * FRAME_S, 0.24);
    }
    case 'held':
      return part('gut', HELD_S.from + seconds * HELD_S.rate, 0.4);
    case 'proud':
      return part('flex', fighter.clipS, 0.6);
    case 'salute':
      return fighter.clipS < SALUTE_S
        ? part('salute', fighter.clipS, 0.3)
        : part('stance', clockS, 0.6);
    case 'beaten':
      return part('gut', 0.9 + Math.sin(seconds * 2.2) * BEATEN_RATE, 0.7);
    default:
      return part('stance', clockS, 0.34);
  }
}
