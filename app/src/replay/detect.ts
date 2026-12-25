// Which moments are worth keeping, told from the player's state sample by sample.
import type { EventType } from './types';

export interface Signals {
  mode: 'car' | 'foot' | 'heli' | 'other';
  x: number;
  y: number;
  z: number;
  /** Ground speed, m/s. */
  speed: number;
  /** Tyres of the car: 0 hold, 1 full drift. */
  slide: number;
  /** Height above the ground under the player, m. */
  height: number;
  grounded: boolean;
  impact: 'car' | 'train' | 'beaten' | 'drowned' | null;
  wrecked: boolean;
  detained: boolean;
  stars: number;
}

const CRASH_DROP_MPS = 7;
const CRASH_FROM_MPS = 9;
const CRASH_WINDOW_S = 0.3;
const JUMP_HEIGHT_M = 1.2;
const JUMP_LEAST_S = 0.45;
const DRIFT_SLIDE = 0.5;
const DRIFT_MPS = 9;
const DRIFT_LEAST_S = 1.5;
const CHASE_STARS = 2;
const CHASE_LEAST_S = 8;
const FALL_M = 4;
/** The same kind of moment is not reported again this soon, s. */
const AGAIN_S = 20;
/** Further than this in one sample is a teleport, m. */
const TELEPORT_M = 15;

export interface Detector {
  step(now: Signals, t: number): EventType[];
}

export function createDetector(): Detector {
  let last: Signals | null = null;
  const speeds: { t: number; speed: number }[] = [];
  const reported = new Map<EventType, number>();
  let airS = 0;
  let driftS = 0;
  let chaseS = 0;
  let chaseTold = false;
  let peak: number | null = null;

  return {
    step(now, t) {
      const found: EventType[] = [];
      const tell = (type: EventType): void => {
        if (t - (reported.get(type) ?? -Infinity) < AGAIN_S) return;
        reported.set(type, t);
        found.push(type);
      };
      const before = last;
      last = { ...now };
      const jumped =
        !before ||
        Math.hypot(now.x - before.x, now.z - before.z) > TELEPORT_M ||
        before.mode !== now.mode;
      if (before) {
        if (now.impact && !before.impact) tell(now.impact === 'car' ? 'hit' : 'wasted');
        if (now.wrecked && !before.wrecked) tell('heli');
        if (now.detained && !before.detained) tell('arrest');
      }
      const dt = before ? Math.min(0.5, Math.max(0, t - (speeds.at(-1)?.t ?? t))) : 0;
      if (jumped) {
        speeds.length = 0;
        airS = driftS = 0;
        peak = null;
      }
      speeds.push({ t, speed: now.speed });
      while (speeds.length > 1 && t - speeds[0]!.t > CRASH_WINDOW_S) speeds.shift();

      if (now.stars >= CHASE_STARS) {
        chaseS += dt;
        if (chaseS >= CHASE_LEAST_S && !chaseTold && now.speed > 3) {
          chaseTold = true;
          tell('chase');
        }
      } else if (now.stars === 0) {
        chaseS = 0;
        chaseTold = false;
      }
      if (jumped || now.impact === 'train') return found;

      if (now.mode === 'car') {
        const fastest = Math.max(...speeds.map(s => s.speed));
        if (fastest >= CRASH_FROM_MPS && fastest - now.speed >= CRASH_DROP_MPS) {
          tell('crash');
          speeds.length = 0;
        }
        if (now.height > JUMP_HEIGHT_M) airS += dt;
        else {
          if (airS >= JUMP_LEAST_S) tell('jump');
          airS = 0;
        }
        if (now.slide > DRIFT_SLIDE && now.speed > DRIFT_MPS) driftS += dt;
        else {
          if (driftS >= DRIFT_LEAST_S) tell('drift');
          driftS = 0;
        }
      }
      if (now.mode === 'foot') {
        if (!now.grounded) peak = Math.max(peak ?? now.y, now.y);
        else {
          if (peak !== null && peak - now.y >= FALL_M) tell('fall');
          peak = null;
        }
      }
      return found;
    },
  };
}
