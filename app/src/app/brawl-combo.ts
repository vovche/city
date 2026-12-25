// The order of the player's blows and the way of the player to somebody: no Babylon, no page.
import type { ClipName } from '../render/avatars/people-clips';

export interface Blow {
  clip: ClipName;
  /** The fist arrives, and the player may do the next thing, s of the clip. */
  hitS: number;
  restS: number;
  /** Throws anybody down. */
  heavy: boolean;
  /** How near one must be, m. */
  reachM: number;
}

const JAB: Blow = { clip: 'jab', hitS: 0.27, restS: 0.5, heavy: false, reachM: 1.1 };
const HOOK: Blow = { clip: 'hook', hitS: 0.35, restS: 0.6, heavy: false, reachM: 1.05 };
const PUNCH: Blow = { clip: 'punch', hitS: 0.45, restS: 0.8, heavy: true, reachM: 1.2 };
const KICK: Blow = { clip: 'kick', hitS: 0.75, restS: 1.15, heavy: true, reachM: 1.35 };
/** One click after another goes through a row; the next fight takes the next row. */
const ROWS: readonly (readonly Blow[])[] = [
  [JAB, HOOK, KICK],
  [HOOK, JAB, PUNCH],
  [JAB, JAB, KICK],
  [JAB, HOOK, PUNCH],
];
/** Clicks further apart than this start again, s. */
const ROW_BREAK_S = 1.3;

export interface Combo {
  /** `sinceS`: time since the last blow ended. */
  next(sinceS: number): Blow;
}

export function createCombo(): Combo {
  let row = 0;
  let step = 0;
  return {
    next(sinceS) {
      if (step > 0 && sinceS > ROW_BREAK_S) {
        row++;
        step = 0;
      }
      const blows = ROWS[row % ROWS.length]!;
      const blow = blows[step]!;
      step++;
      if (step === blows.length) {
        row++;
        step = 0;
      }
      return blow;
    },
  };
}
