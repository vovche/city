// Rounds of a bout: the greeting, the clock, who won and how long everybody enjoys it. Pure.
import type { Corner, FightEvent } from './events';
import { enter, FPS, FULL_HEALTH, type Fighter } from './fighter';

export const ROUND_S = 60;
export const WINS = 2;
/** From the middle of the ring to each fighter at the beginning, m. */
const START_M = 1.05;
const GREET_F = { first: 190, next: 110 };
/** When the winner lowers the fists, when the next round begins, frames after the last blow. */
const PROUD_F = 95;
const AFTER_F = 250;
/** The last blow is seen slowly, frames of the fight and share of the speed. */
const SLOW_F = 46;
const SLOW = 0.3;

export type Stage = 'greeting' | 'fight' | 'after' | 'over';

export interface Rounds {
  stage: Stage;
  number: number;
  /** Left on the clock, frames. */
  leftF: number;
  /** Since the stage began. */
  frames: number;
  winner: Corner | null;
  /** How fast time goes, 0 … 1. */
  pace(): number;
  step(): void;
}

export function createRounds(fighters: readonly [Fighter, Fighter], events: FightEvent[]): Rounds {
  const place = (): void => {
    fighters.forEach((fighter, i) => {
      const { wins } = fighter;
      enter(fighter, rounds.number === 1 ? 'salute' : 'ready');
      Object.assign(fighter, {
        x: 0,
        z: i ? START_M : -START_M,
        yaw: i ? Math.PI : 0,
        y: 0,
        vy: 0,
        pushX: 0,
        pushZ: 0,
        health: FULL_HEALTH,
        clipS: 0,
        low: false,
        guard: false,
        prone: false,
        waiting: null,
        wins,
      });
    });
  };
  const begin = (number: number): void => {
    rounds.number = number;
    rounds.stage = 'greeting';
    rounds.frames = 0;
    rounds.leftF = ROUND_S * FPS;
    rounds.winner = null;
    place();
    events.push({ type: 'round', number });
  };
  const finish = (winner: Corner | null, timeUp: boolean): void => {
    rounds.stage = 'after';
    rounds.frames = 0;
    rounds.winner = winner;
    if (winner !== null) fighters[winner].wins++;
    const flawless = winner !== null && fighters[winner].health === FULL_HEALTH;
    events.push({ type: 'round-over', winner, flawless, timeUp });
  };

  const rounds: Rounds = {
    stage: 'greeting',
    number: 1,
    leftF: ROUND_S * FPS,
    frames: 0,
    winner: null,
    pace: () =>
      rounds.stage === 'after' && rounds.frames < SLOW_F && fighters.some(f => f.health === 0)
        ? SLOW
        : 1,
    step() {
      rounds.frames++;
      const [a, b] = fighters;
      if (rounds.stage === 'greeting') {
        if (rounds.frames < (rounds.number === 1 ? GREET_F.first : GREET_F.next)) return;
        for (const fighter of fighters) enter(fighter, 'ready');
        rounds.stage = 'fight';
        rounds.frames = 0;
        events.push({ type: 'fight' });
      } else if (rounds.stage === 'fight') {
        rounds.leftF--;
        const fell = a.health === 0 || b.health === 0;
        if (!fell && rounds.leftF > 0) return;
        finish(a.health === b.health ? null : a.health > b.health ? 0 : 1, !fell);
      } else if (rounds.stage === 'after') {
        const { winner } = rounds;
        const best = winner === null ? null : fighters[winner];
        for (const fighter of fighters)
          if (fighter !== best && fighter.phase === 'ready' && fighter.health > 0)
            enter(fighter, 'beaten');
        if (best && rounds.frames >= PROUD_F && best.phase === 'ready') {
          enter(best, 'proud');
          best.clipS = 0;
        }
        if (rounds.frames < AFTER_F) return;
        if (winner === null || best!.wins < WINS) begin(rounds.number + 1);
        else {
          rounds.stage = 'over';
          rounds.frames = 0;
          events.push({ type: 'bout-over', winner });
        }
      }
    },
  };
  begin(1);
  return rounds;
}
