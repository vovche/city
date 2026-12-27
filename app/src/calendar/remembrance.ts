import { kyivClock } from '../sky/sky-time';

export const MINUTE_MS = 60_000;
const HOUR = 9;
let checkedMs = -1;
let startMs: number | null = null;

/** The same real minute for everyone, including in «Авто» and on a seasonal map.
 * Cache only the timezone conversion. A tab can enter or leave the minute on any frame. */
export function remembranceStart(nowMs: number, aheadMs = 0): number | null {
  const minuteMs = Math.floor(nowMs / MINUTE_MS) * MINUTE_MS;
  if (minuteMs !== checkedMs) {
    const { hour, minute } = kyivClock(new Date(minuteMs));
    if (hour === HOUR && minute === 0) startMs = minuteMs;
    else if (hour === HOUR - 1 && minute === 59) startMs = minuteMs + MINUTE_MS;
    else startMs = null;
    checkedMs = minuteMs;
  }
  return startMs !== null && nowMs + aheadMs >= startMs ? startMs : null;
}
