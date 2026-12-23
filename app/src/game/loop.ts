import { TICK_DT } from './state';
export const MAX_TICKS_PER_FRAME = 5;
/** A longer frame counts as this much time, s: a slow device plays slowly instead of freezing. */
const MAX_FRAME_S = 0.25;
export interface TickLoop {
  frame(dt: number): number;
  reset(): void;
}
export function createTickLoop(tick: () => void): TickLoop {
  let accumulator = 0;
  return {
    frame(dt) {
      accumulator += Math.min(MAX_FRAME_S, Math.max(0, dt));
      let count = 0;
      while (accumulator >= TICK_DT && count < MAX_TICKS_PER_FRAME) {
        tick();
        accumulator -= TICK_DT;
        count++;
      }
      if (count === MAX_TICKS_PER_FRAME && accumulator >= TICK_DT) accumulator = 0;
      return accumulator / TICK_DT;
    },
    reset() {
      accumulator = 0;
    },
  };
}
export function interpolate(a: number, b: number, alpha: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, alpha));
}

const TWO_PI = Math.PI * 2;

/** Wraps an angle into (−π, π], so headings either side of the seam stay neighbours. */
function normalizeAngle(angle: number): number {
  let value = angle % TWO_PI;
  if (value <= -Math.PI) value += TWO_PI;
  else if (value > Math.PI) value -= TWO_PI;
  return value;
}

/** Interpolates two headings along the shortest arc: 350° → 10° passes through 0°, not 180°. */
export function interpolateAngle(a: number, b: number, alpha: number): number {
  const t = Math.max(0, Math.min(1, alpha));
  return normalizeAngle(a + normalizeAngle(b - a) * t);
}
