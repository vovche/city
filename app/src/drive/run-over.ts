// Somebody run over: falls on the back or on the face the way the car pushes, lies and gets up
// (clips hit_back and hit_front of moves.bin). Pure.

/** Timing of both clips, s; tools/people/humans/motions.py holds the same three. */
export const FALL_S = 0.9;
export const LIE_S = 0.8;
export const RISE_S = 2.6;
/** Held here, the body lies still. */
export const DOWN_S = FALL_S + LIE_S;
export const RUN_OVER_S = DOWN_S + RISE_S;
/** The body turns into the line of the push this fast, s. */
const TURN_S = 0.15;

export type RunOverClip = 'hit_back' | 'hit_front';

/** 0 upright … 1 flat on the ground. */
export function fallAmount(elapsedS: number): number {
  if (elapsedS < FALL_S) return (Math.max(0, elapsedS) / FALL_S) ** 2;
  const rise = Math.min(1, Math.max(0, (elapsedS - DOWN_S) / RISE_S));
  return 1 - rise * rise * (3 - 2 * rise);
}

/**
 * Which way somebody who looks towards `yaw` (0 = −z) falls when pushed along (dirX, dirZ), and
 * the heading that puts the fall on that line: it takes at most a quarter turn.
 */
export function runOver(
  yaw: number,
  dirX: number,
  dirZ: number,
): { clip: RunOverClip; yaw: number } {
  const forward = -Math.sin(yaw) * dirX - Math.cos(yaw) * dirZ > 0;
  const side = forward ? -1 : 1;
  return {
    clip: forward ? 'hit_front' : 'hit_back',
    yaw: Math.atan2(side * dirX, side * dirZ),
  };
}

/** The heading `elapsedS` after the hit: from `from` into `to`, the shorter way. */
export function turnInto(from: number, to: number, elapsedS: number): number {
  const turn = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + turn * Math.min(1, elapsedS / TURN_S);
}
