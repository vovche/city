// One move runs into the next without a seam: what the body was doing at the change is kept as a
// difference, with its speed, and dies away on a soft spring while the new recording plays at full
// strength from the first frame. Nothing is mixed, so nothing swims or freezes. Pure.
import { mulQuat } from '../../render/avatars/crowd-math';
import { CLIP_BONES, type ClipFrame } from '../clips';

const TURNS = CLIP_BONES * 4;
/** Fastest turn that is carried over the change, rad/s: a slip of the recording is not. */
const MOST_RAD_S = 16;
const MOST_M_S = 2.5;

const a = new Float64Array(4);
const b = new Float64Array(4);

/** Rotation vector of a * b⁻¹. */
function between(
  from: Float64Array,
  to: Float64Array,
  i: number,
  out: Float64Array,
  o: number,
): void {
  for (let k = 0; k < 4; k++) b[k] = k < 3 ? -to[i * 4 + k]! : to[i * 4 + k]!;
  mulQuat(from, i * 4, b, 0, a, 0);
  const sign = a[3]! < 0 ? -1 : 1;
  const sin = Math.sqrt(a[0]! * a[0]! + a[1]! * a[1]! + a[2]! * a[2]!);
  const k = sin < 1e-6 ? 2 * sign : ((2 * Math.atan2(sin, a[3]! * sign)) / sin) * sign;
  for (let j = 0; j < 3; j++) out[o + j] = a[j]! * k;
}

export interface Settler {
  /** The next frame begins something else; it takes about `seconds` to settle. */
  change(seconds: number): void;
  /** Makes the frame of the recording the one to draw. */
  settle(frame: ClipFrame, dt: number): void;
  reset(): void;
}

export function createSettler(): Settler {
  const turns = new Float64Array(TURNS);
  const before = new Float64Array(TURNS);
  const pelvis = new Float64Array(3);
  const pelvisBefore = new Float64Array(3);
  /** Differences and their speeds: a rotation vector per bone, then the pelvis. */
  const off = new Float64Array(CLIP_BONES * 3 + 3);
  const speed = new Float64Array(CLIP_BONES * 3 + 3);
  const P = CLIP_BONES * 3;
  const old = new Float64Array(3);
  let known = 0;
  let lastDt = 1 / 60;
  let changing = false;
  let rate = 20;

  return {
    change(seconds) {
      changing = true;
      // A critically damped spring has lost 95 % after 4.74 / rate.
      rate = 4.74 / seconds;
    },
    reset() {
      known = 0;
      changing = false;
      off.fill(0);
      speed.fill(0);
    },
    settle(frame, dt) {
      if (changing && known > 0) {
        for (let i = 0; i < CLIP_BONES; i++) {
          between(turns, frame.turns, i, off, i * 3);
          if (known > 1) {
            between(turns, before, i, old, 0);
            for (let k = 0; k < 3; k++) {
              const value = old[k]! / lastDt;
              speed[i * 3 + k] = Math.max(-MOST_RAD_S, Math.min(MOST_RAD_S, value));
            }
          }
        }
        for (let k = 0; k < 3; k++) {
          off[P + k] = pelvis[k]! - frame.pelvis[k]!;
          const value = known > 1 ? (pelvis[k]! - pelvisBefore[k]!) / lastDt : 0;
          speed[P + k] = Math.max(-MOST_M_S, Math.min(MOST_M_S, value));
        }
      } else if (dt > 0) {
        const fade = Math.exp(-rate * dt);
        for (let i = 0; i < off.length; i++) {
          const push = speed[i]! + rate * off[i]!;
          off[i] = (off[i]! + push * dt) * fade;
          speed[i] = (speed[i]! - rate * push * dt) * fade;
        }
      }
      changing = false;
      for (let i = 0; i < CLIP_BONES; i++) {
        const o = i * 3;
        const x = off[o]!,
          y = off[o + 1]!,
          z = off[o + 2]!;
        const angle = Math.sqrt(x * x + y * y + z * z);
        if (angle < 1e-5) continue;
        const sin = Math.sin(angle / 2) / angle;
        a[0] = x * sin;
        a[1] = y * sin;
        a[2] = z * sin;
        a[3] = Math.cos(angle / 2);
        mulQuat(a, 0, frame.turns, i * 4, frame.turns, i * 4);
      }
      for (let k = 0; k < 3; k++) frame.pelvis[k]! += off[P + k]!;
      if (dt <= 0 && known > 0) return;
      before.set(turns);
      pelvisBefore.set(pelvis);
      turns.set(frame.turns);
      pelvis.set(frame.pelvis);
      if (dt > 0) lastDt = dt;
      known = Math.min(2, known + 1);
    },
  };
}
