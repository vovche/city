// When the seasonal fair at Batiuka street is open and what is sold there. The days and hours are
// those of the decisions of the executive committee of Okhtyrka 199 of 14.11.2024 (December to
// February) and 78 of 07.05.2025 (June to August): Wednesday, Friday and the weekend, 7:00-20:00.
// The game repeats them every year; what lies on which table is made up. Pure.
import type { CityTime } from '../render/okh-art/city-time';
import { isWinterMonth, seasonMonth, type SeasonChoice } from '../season/state';
import { kyivClock } from '../sky/sky-time';

const SUMMER_MONTHS: readonly number[] = [6, 7, 8];
/** Sunday is 0. */
const FAIR_DAYS: readonly number[] = [0, 3, 5, 6];
/** The game has three hours: only its night, 22:00, is past the closing time. */
const CLOSED: CityTime = 'night';

/** The goods of one stall after another. */
export const GOODS = {
  winter:
    'potatoes honey cabbage apples carrots onions beets pumpkins potatoes apples cabbage honey',
  summer:
    'tomatoes honey cucumbers potatoes apples cabbage tomatoes carrots cucumbers onions honey potatoes',
} as const;
export type FairSeason = keyof typeof GOODS;

export interface FairMoment {
  now: Date;
  /** The `?date=MM-DD` of the address, which stands for today. */
  forced: string | null;
  season: SeasonChoice;
  time: CityTime;
}

/** Which goods are out at this moment; null: there is no fair. */
export function fairAt({ now, forced, season, time }: FairMoment): FairSeason | null {
  if (time === CLOSED) return null;
  const clock = kyivClock(now);
  const [month, day] = (forced ? forced.split('-').map(Number) : [clock.month, clock.day]) as [
    number,
    number,
  ];
  if (!FAIR_DAYS.includes(new Date(Date.UTC(clock.year!, month - 1, day)).getUTCDay())) return null;
  const shown = seasonMonth(season, month);
  return isWinterMonth(shown) ? 'winter' : SUMMER_MONTHS.includes(shown) ? 'summer' : null;
}
