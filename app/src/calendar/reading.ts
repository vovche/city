// How long a text of the calendar stays before its button works. Pure.

export const READING = {
  /** Time for one character: about 16 characters a second, a calm reader of 14. */
  msPerChar: 60,
  minMs: 3000,
  maxMs: 30_000,
  /** After a wrong answer the options wait, so guessing does not pay. */
  retryMs: 4000,
} as const;

export const readingMs = (...texts: readonly string[]): number =>
  Math.min(READING.maxMs, Math.max(READING.minMs, texts.join(' ').length * READING.msPerChar));
