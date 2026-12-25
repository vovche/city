// Progress through a day's quest. Pure; the running game keeps one record and saves it.
import type { Day, Step } from './types';

export interface Progress {
  /** Indexes of done targets; the goal, if any, has index `steps.length`. */
  done: number[];
  paid: boolean;
}

/** Saved records by date key; only the latest few are kept. */
export type Book = Record<string, Progress>;
const KEPT = 10;

export const targets = (day: Day): readonly Step[] =>
  day.goal ? [...day.steps, day.goal] : day.steps;

/** A target can be used when it is not done; the goal waits for every step. */
export function open(day: Day, progress: Progress, index: number): boolean {
  if (index < 0 || index >= targets(day).length || progress.done.includes(index)) return false;
  return index < day.steps.length || day.steps.every((_, i) => progress.done.includes(i));
}

export const complete = (day: Day, progress: Progress): boolean =>
  targets(day).every((_, i) => progress.done.includes(i));

/** Does a target, if it is open and the answer is right. Returns the reward paid by this call. */
export function solve(day: Day, progress: Progress, index: number, answer?: number): number | null {
  if (!open(day, progress, index)) return null;
  const question = targets(day)[index]!.ask;
  if (question && answer !== question.answer) return null;
  progress.done.push(index);
  if (progress.paid || !complete(day, progress)) return 0;
  progress.paid = true;
  return day.reward;
}

export function parseBook(text: string | null): Book {
  const book: Book = {};
  try {
    for (const [key, value] of Object.entries(JSON.parse(text ?? '{}') as Book)) {
      if (!Array.isArray(value?.done)) continue;
      const done = value.done.filter(i => Number.isInteger(i) && i >= 0);
      book[key] = { done: [...new Set(done)], paid: value.paid === true };
    }
  } catch {
    // Damaged: every quest starts anew.
  }
  return book;
}

export function progressOf(book: Book, key: string): Progress {
  const keys = Object.keys(book).filter(k => k !== key);
  for (const old of keys.sort().slice(0, Math.max(0, keys.length - KEPT + 1))) delete book[old];
  return (book[key] ??= { done: [], paid: false });
}
