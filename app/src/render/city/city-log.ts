// What the town did and what it cost: the last rare events (uploads, swaps, sun maps) and the
// times of the start. For the diagnostics and for hunting hitches; nothing here runs per frame.

/** Events that are kept. */
const KEEP = 400;

export interface CityEvent {
  /** `performance.now()` at its end. */
  at: number;
  what: string;
  /** Time on the main thread, ms. */
  ms: number;
  bytes: number;
}

const events: CityEvent[] = [];
let next = 0;

export function noteEvent(what: string, ms: number, bytes = 0): void {
  events[next % KEEP] = { at: performance.now(), what, ms, bytes };
  next++;
}

/** Runs `work` and notes how long it held the main thread. */
export function timed<T>(what: string, work: () => T, bytes = 0): T {
  const from = performance.now();
  const result = work();
  noteEvent(what, performance.now() - from, bytes);
  return result;
}

/** Oldest first. */
export const recentEvents = (): CityEvent[] =>
  events.length < KEEP
    ? [...events]
    : [...events.slice(next % KEEP), ...events.slice(0, next % KEEP)];

const steps: [name: string, at: number][] = [];

/** A step of the start is done; times count from the opening of the page, ms. */
export function markStart(name: string): void {
  steps.push([name, Math.round(performance.now())]);
}

export const startSteps = (): readonly (readonly [name: string, at: number])[] => steps;
