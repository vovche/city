// The one season of the game: the choice of the player and whether it is winter now. Shared by the
// renderer, the sky, the weather, the sounds and the drive; safe to read in unit tests.

export const SEASON_CHOICES = ['auto', 'summer', 'winter'] as const;
/** `auto`: by the calendar, the real date or `?date=MM-DD`. */
export type SeasonChoice = (typeof SEASON_CHOICES)[number];

export const parseSeason = (value: unknown): SeasonChoice | null =>
  SEASON_CHOICES.includes(value as SeasonChoice) ? (value as SeasonChoice) : null;

const WINTER_MONTHS: readonly number[] = [12, 1, 2];
/** The month that stands for a season chosen by hand. */
const MONTH_OF = { summer: 7, winter: 1 } as const;

export const seasonNow = { choice: 'auto' as SeasonChoice, winter: false };

/** `today`: the month of the calendar, 1..12. */
export const seasonMonth = (choice: SeasonChoice, today: number): number =>
  choice === 'auto' ? today : MONTH_OF[choice];

export const isWinterMonth = (month: number): boolean => WINTER_MONTHS.includes(month);

/**
 * Sets the season of the moment. `forced`: the `?date=MM-DD` of the address. An automated browser
 * without a date keeps summer, so that screenshots and measurements do not follow the calendar.
 */
export function applySeason(forced: string | null, automated: boolean, now = new Date()): void {
  const today = forced
    ? Number(forced.slice(0, 2))
    : automated
      ? MONTH_OF.summer
      : now.getMonth() + 1;
  seasonNow.winter = isWinterMonth(seasonMonth(seasonNow.choice, today));
}
