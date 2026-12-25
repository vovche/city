// Near misses: a thing that was ahead and passed the side of the car by a hand's width, without
// a touch. Driving straight at something never counts: its side gap is not positive.
import type { GroundBox } from '../city-collision';

/** Widest side gap that still counts, m. */
export const NEAR_GAP_M = 1;
/** The same thing counts again only after this long, s. */
const AGAIN_AFTER_S = 5;

export interface PassingCar {
  x: number;
  z: number;
  yaw: number;
  halfLength: number;
  halfWidth: number;
}

export interface NearTracker {
  /** Report every thing around the car once per frame, then call `end`. */
  see(key: string | number, box: Readonly<GroundBox>, car: PassingCar): void;
  /** Gaps of the passes finished in this frame, m; the array is reused. */
  end(dt: number): readonly number[];
  reset(): void;
}

export function createNearTracker(): NearTracker {
  /** Things met ahead: the smallest side gap while the car goes past them. */
  const passing = new Map<string | number, { seen: number; gap: number }>();
  const done = new Map<string | number, number>();
  const gaps: number[] = [];
  let frame = 0;
  let fresh = true;

  return {
    see(key, box, car) {
      if (fresh) {
        gaps.length = 0;
        frame++;
        fresh = false;
      }
      const fx = -Math.sin(car.yaw);
      const fz = -Math.cos(car.yaw);
      const dx = box.cx - car.x;
      const dz = box.cz - car.z;
      const along = dx * fx + dz * fz;
      let pass = passing.get(key);
      if (pass && pass.seen < frame - 1) pass = undefined;
      if (along > car.halfLength) {
        passing.set(key, { seen: frame, gap: Infinity });
        return;
      }
      if (!pass) return;
      pass.seen = frame;
      // Right of the nose is (−fz, fx).
      const across = Math.abs(dx * -fz + dz * fx);
      const reach =
        Math.abs(box.ux * -fz + box.uz * fx) * box.hu +
        Math.abs(box.vx * -fz + box.vz * fx) * box.hv;
      pass.gap = Math.min(pass.gap, across - car.halfWidth - reach);
      // Only when the tail is past too: it may still swing into the thing.
      if (along >= -car.halfLength) return;
      passing.delete(key);
      if (pass.gap > 0 && pass.gap <= NEAR_GAP_M && !done.has(key)) {
        gaps.push(pass.gap);
        done.set(key, AGAIN_AFTER_S);
      }
    },
    end(dt) {
      if (fresh) {
        gaps.length = 0;
        frame++;
      }
      fresh = true;
      for (const [key, { seen }] of passing) if (seen < frame) passing.delete(key);
      for (const [key, left] of done)
        if (left <= dt) done.delete(key);
        else done.set(key, left - dt);
      return gaps;
    },
    reset() {
      passing.clear();
      done.clear();
      gaps.length = 0;
      fresh = true;
    },
  };
}
