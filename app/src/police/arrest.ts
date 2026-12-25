// When an officer has held the player long enough. Pure.

/** An officer this near to the player on foot holds them, m. */
export const FOOT_REACH_M = 1.5;
/** Police this near to the player's standing car hold them, m. */
export const CAR_REACH_M = 6;
/** A car slower than this may be held, m/s. */
export const CAR_HELD_MPS = 2;
export const ARREST_HOLD_S = 1.2;
/** Getting away takes back the hold this many times faster than it was won. */
const RELEASE_RATE = 2;

export interface Hold {
  seconds: number;
}

/** True in the step in which the hold is complete. */
export function stepHold(hold: Hold, dt: number, held: boolean): boolean {
  hold.seconds = held ? hold.seconds + dt : Math.max(0, hold.seconds - dt * RELEASE_RATE);
  if (hold.seconds < ARREST_HOLD_S) return false;
  hold.seconds = 0;
  return true;
}
