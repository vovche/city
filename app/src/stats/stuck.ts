// Notices a player who cannot get on: pushes without moving, fell under the map, keeps coming back
// to the same place. Pure. The bog and the tow report themselves through `Collector.stuck`.

/** Pushing this long … s */
const PUSH_S = 5;
/** … without getting further than this, m. */
const PUSH_M = 1;
/** This far under the ground is a fall through the map, m. */
const UNDER_M = 8;
/** Two rescues this close in place, m, and time, s, mean a bad place. */
const AGAIN_M = 30;
const AGAIN_S = 120;

export type StuckReason = 'push' | 'under' | 'again';

export interface StuckSample {
  x: number;
  y: number;
  z: number;
  /** Ground below the player; null when it is not known (inside a building, not loaded). */
  ground: number | null;
  /** The player asks to move, and nothing in the game forbids it (arrest, scene, open panel). */
  pushing: boolean;
}

export interface StuckWatch {
  /** Once a frame; reports a trouble once, until the player gets out of it. */
  step(dt: number, sample: StuckSample): StuckReason | null;
  /** The player was put back on the road, by a respawn or a tow. */
  rescued(x: number, z: number): StuckReason | null;
}

export function createStuckWatch(): StuckWatch {
  let clock = 0;
  let from: { x: number; z: number } | null = null;
  let pushed = 0;
  let told = false;
  let below = false;
  let last: { x: number; z: number; at: number } | null = null;

  const release = (): void => {
    from = null;
    pushed = 0;
    told = false;
  };

  return {
    step(dt, { x, y, z, ground, pushing }) {
      clock += dt;
      const under = ground !== null && y < ground - UNDER_M;
      if (under && !below) {
        below = true;
        return 'under';
      }
      if (ground !== null && !under) below = false;
      if (from && Math.hypot(x - from.x, z - from.z) > PUSH_M) release();
      if (!pushing) {
        // Let go of the key: the count starts again, but the same trouble is not told twice.
        pushed = 0;
        return null;
      }
      from ??= { x, z };
      pushed += dt;
      if (told || pushed < PUSH_S) return null;
      told = true;
      return 'push';
    },
    rescued(x, z) {
      release();
      const again =
        last !== null && clock - last.at < AGAIN_S && Math.hypot(x - last.x, z - last.z) < AGAIN_M;
      last = { x, z, at: clock };
      return again ? 'again' : null;
    },
  };
}
