// What a session was made of: the first steps of a newcomer, what was tried, and what came right
// before the end. Pure.
import { cellOf } from './packet';

/** Movement that counts as having started to play, m. */
const MOVED_M = 5;
const DRIVE_M = 1000;
/** A longer jump between two frames is a teleport, m. */
const JUMP_M = 20;
/** What happened longer ago than this did not make the player leave, s. */
const BEFORE_END_S = 60;
/** A mode shorter than this was not really tried, s. */
const TRIED_S = 5;
export const MOST_USED = 24;

/** In the order a newcomer goes through them. */
export const FIRST_STEPS = ['loaded', 'moved', 'drove', 'drove-km', 'left-car'] as const;
export type FirstStep = (typeof FIRST_STEPS)[number];

export interface JourneySample {
  mode: string;
  x: number;
  z: number;
  active: boolean;
}

export interface Journey {
  /** Once a frame; names a step the first time this session reaches it. */
  frame(dt: number, sample: JourneySample): FirstStep | null;
  deed(name: string): void;
  /** For the end of the session. */
  summary(): { last: string; cell: number | null; used: string[] };
}

export function createJourney(): Journey {
  const reached = new Set<FirstStep>();
  const used = new Set<string>();
  const tried = new Map<string, number>();
  let clock = 0;
  let moved = 0;
  let driven = 0;
  let from: { x: number; z: number; mode: string } | null = null;
  let last = { name: '', at: -Infinity };

  const use = (name: string): void => {
    if (used.size < MOST_USED) used.add(name);
  };
  const once = (step: FirstStep, now: boolean): FirstStep | null => {
    if (!now || reached.has(step)) return null;
    reached.add(step);
    return step;
  };

  return {
    frame(dt, { mode, x, z, active }) {
      clock += dt;
      const before = from;
      from = { x, z, mode };
      if (active && !used.has(mode)) {
        const seconds = (tried.get(mode) ?? 0) + dt;
        tried.set(mode, seconds);
        if (seconds >= TRIED_S) use(mode);
      }
      if (!before) return null;
      const way = Math.hypot(x - before.x, z - before.z);
      if (way < JUMP_M && active) {
        moved += way;
        if (mode === 'car') driven += way;
      }
      // One step a frame is enough: the next one is told in the next frame.
      return (
        once('moved', moved >= MOVED_M) ??
        once('drove', driven >= MOVED_M) ??
        once('drove-km', driven >= DRIVE_M) ??
        once('left-car', driven >= MOVED_M && before.mode === 'car' && mode === 'foot')
      );
    },
    deed(name) {
      use(name);
      last = { name, at: clock };
    },
    summary: () => ({
      last: clock - last.at <= BEFORE_END_S ? last.name : 'calm',
      cell: from && cellOf(from.x, from.z),
      used: [...used],
    }),
  };
}
