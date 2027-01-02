// What happens in a bout, for whoever draws it, sounds it and counts it. Pure.
import type { Limb } from './clips';
import type { Effect, Level } from './moves';

export type Corner = 0 | 1;

export type FightEvent =
  | {
      type: 'hit';
      by: Corner;
      limb: Limb;
      level: Level;
      effect: Effect;
      heavy: boolean;
      damage: number;
      /** Blows in a row, this one counted. */
      row: number;
      rowDamage: number;
      /** The other one was about to strike. */
      counter: boolean;
      ko: boolean;
    }
  | { type: 'guard'; by: Corner; limb: Limb; level: Level; heavy: boolean }
  | { type: 'swing'; by: Corner; limb: Limb; heavy: boolean }
  | { type: 'hold' | 'shove' | 'escape'; by: Corner }
  | { type: 'land'; who: Corner; hard: boolean }
  | { type: 'ropes'; who: Corner; x: number; z: number; speed: number }
  | { type: 'round'; number: number }
  | { type: 'fight' }
  | { type: 'round-over'; winner: Corner | null; flawless: boolean; timeUp: boolean }
  | { type: 'bout-over'; winner: Corner };
