// The moment whose stars the night shows: an evening in Okhtyrka, today's or of a chosen season.
// The game has one night hour and no season of its own. Pure.
import type { SkySource } from './state';

const ZONE = 'Europe/Kyiv';
/** The clock of the game's «Ніч». */
export const NIGHT_CLOCK_H = 22;
/** Month (1..12) of the middle of a season. */
const SEASON_MONTH: Readonly<Record<Exclude<SkySource, 'today'>, number>> = {
  winter: 1,
  spring: 4,
  summer: 7,
  autumn: 10,
};
const SEASON_DAY = 15;

const kyiv = new Intl.DateTimeFormat('en-US', {
  timeZone: ZONE,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  hourCycle: 'h23',
});

function kyivClock(at: Date): Record<string, number> {
  return Object.fromEntries(kyiv.formatToParts(at).map(p => [p.type, Number(p.value)]));
}

/** The instant of a wall clock hour in Okhtyrka. */
export function okhtyrkaTime(year: number, month: number, day: number, hour: number): Date {
  const guess = Date.UTC(year, month - 1, day, hour);
  const seen = kyivClock(new Date(guess));
  const offset = Date.UTC(seen.year!, seen.month! - 1, seen.day, seen.hour, seen.minute) - guess;
  return new Date(guess - offset);
}

/** `forced`: the `?date=MM-DD` of the address, which stands for today. */
export function skyInstant(source: SkySource, now: Date, forced: string | null): Date {
  const clock = kyivClock(now);
  let month = clock.month!;
  let day = clock.day!;
  if (source !== 'today') [month, day] = [SEASON_MONTH[source], SEASON_DAY];
  else if (forced) [month, day] = forced.split('-').map(Number) as [number, number];
  return okhtyrkaTime(clock.year!, month, day, NIGHT_CLOCK_H);
}
