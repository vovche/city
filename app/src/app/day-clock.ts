// Which hour the city should have: the player's choice, or the three in turn («Авто»). Pure.
import type { CityTime } from '../render/okh-art/city-time';

export type TimeChoice = CityTime | 'auto';

/** «Авто»: how long each hour lasts, s of play. Together one day of 24 minutes. */
export const DAY_CYCLE_S: Readonly<Record<CityTime, number>> = {
  day: 12 * 60,
  dusk: 4 * 60,
  night: 8 * 60,
};
/** A change of the hour takes this long, s. */
export const TIME_TRANSITION_S = 4;

const NEXT: Readonly<Record<CityTime, CityTime>> = { day: 'dusk', dusk: 'night', night: 'day' };

export interface DayClock {
  /** The hour that should be shown now; `dt` seconds of play since the last call. */
  step(choice: TimeChoice, dt: number): CityTime;
}

/** `start`: the hour the city was booted with. */
export function createDayClock(start: CityTime): DayClock {
  let hour = start;
  let spent = 0;
  return {
    step(choice, dt) {
      if (choice !== 'auto') {
        hour = choice;
        spent = 0;
        return hour;
      }
      spent += dt;
      if (spent >= DAY_CYCLE_S[hour]) {
        spent -= DAY_CYCLE_S[hour];
        hour = NEXT[hour];
      }
      return hour;
    },
  };
}
