// Skating: where the blades, the hips and the chest are by how the body moves over the ice. Strides
// with a long push to the side, crossovers in a turn, cuts of the letter C backwards, a hockey stop.
// Every blade on the ice looks where it goes. Pure.
import type { IcePose } from './ice-pose';

export interface Going {
  /** To the left and forwards of the body, m/s and m/s². */
  vx: number;
  vz: number;
  ax: number;
  az: number;
}
export interface Strider {
  /** Cycles of two pushes. */
  phase: number;
  /** How hard it pushes, goes backwards, crosses over and brakes, 0 … 1. */
  push: number;
  back: number;
  cross: number;
  stop: number;
  /** Which way the blades turn in a stop. */
  stopSide: number;
  /** Line of travel, from where the body looks, and the lean into a turn to the left, rad. */
  line: number;
  lean: number;
  speed: number;
  /** Snow thrown up by the blades this moment, 0 … 1. */
  snow: number;
}
export const createStrider = (phase = 0): Strider => ({
  ...{ phase, push: 0, back: 0, cross: 0, stop: 0, stopSide: 1, line: 0, lean: 0, speed: 0 },
  snow: 0,
});

const SAMPLES = 64;
type Track = Float64Array;
/** A closed smooth curve through (moment of the cycle, value). */
function track(keys: [number, number][]): Track {
  const out = new Float64Array(SAMPLES);
  const n = keys.length;
  const key = (i: number): [number, number] => {
    const turns = Math.floor(i / n);
    const [u, value] = keys[i - turns * n]!;
    return [u + turns, value];
  };
  for (let s = 0; s < SAMPLES; s++) {
    const u = s / SAMPLES;
    let i = -1;
    while (key(i + 1)[0] <= u) i++;
    const [[a, pa], [b, pb], [c, pc], [d, pd]] = [key(i - 1), key(i), key(i + 1), key(i + 2)];
    const t = (u - b) / (c - b);
    const mb = ((pc - pa) / (c - a)) * (c - b);
    const mc = ((pd - pb) / (d - b)) * (c - b);
    const t2 = t * t;
    const t3 = t2 * t;
    out[s] =
      (2 * t3 - 3 * t2 + 1) * pb + (t3 - 2 * t2 + t) * mb + (3 * t2 - 2 * t3) * pc + (t3 - t2) * mc;
  }
  return out;
}
const at = (curve: Track, u: number): number => {
  const f = (u - Math.floor(u)) * SAMPLES;
  const i = Math.floor(f) % SAMPLES;
  return curve[i]! + (curve[(i + 1) % SAMPLES]! - curve[i]!) * (f - Math.floor(f));
};

/** One foot through a cycle: out to its side, along the way and over the ice, m. */
interface Step {
  out: Track;
  on: Track;
  up: Track;
}
const UP = track([[0, 0], [0.3, 0], [0.58, 0], [0.68, 0.05], [0.82, 0.12], [0.95, 0.03]]); // prettier-ignore
const STRIDE: Step = {
  out: track([[0, 0.07], [0.2, 0.1], [0.42, 0.28], [0.6, 0.5], [0.72, 0.4], [0.88, 0.12]]), // prettier-ignore
  on: track([[0, 0.2], [0.2, 0.08], [0.42, -0.12], [0.6, -0.36], [0.74, -0.34], [0.88, 0.02]]), // prettier-ignore
  up: UP,
};
/** The foot inside a turn pushes away under the body, the outer one steps over it. */
const INNER: Step = {
  out: track([[0, 0.1], [0.2, 0.0], [0.42, -0.24], [0.6, -0.42], [0.74, -0.26], [0.88, 0.06]]), // prettier-ignore
  on: track([[0, 0.12], [0.2, 0.05], [0.42, -0.08], [0.6, -0.26], [0.74, -0.22], [0.88, 0.02]]), // prettier-ignore
  up: UP,
};
const OUTER: Step = {
  out: track([[0, -0.2], [0.2, -0.06], [0.42, 0.22], [0.6, 0.44], [0.74, 0.26], [0.88, -0.14]]), // prettier-ignore
  on: track([[0, 0.24], [0.2, 0.1], [0.42, -0.1], [0.6, -0.3], [0.74, -0.16], [0.88, 0.2]]), // prettier-ignore
  up: UP,
};
/** Backwards both blades stay on the ice and draw arcs. */
const ARCS: Step = {
  out: track([[0, 0.14], [0.25, 0.32], [0.5, 0.38], [0.75, 0.18]]), // prettier-ignore
  on: track([[0, 0.12], [0.25, 0.02], [0.5, -0.1], [0.75, 0.02]]), // prettier-ignore
  up: track([[0, 0], [0.5, 0]]), // prettier-ignore
};

const clamp = (n: number, low: number, high: number): number => Math.min(high, Math.max(low, n));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** How much of the way to a goal a filter of `seconds` goes in `dt`. */
export const toward = (dt: number, seconds: number): number => 1 - Math.exp(-dt / seconds);
export const wrap = (angle: number): number =>
  angle - 2 * Math.PI * Math.round(angle / (2 * Math.PI));

const GRAVITY = 9.81;
/** A glide loses so much speed by itself, m/s². */
const DRAG = 0.5;
const BRAKE_FROM = 3.4;
const LEAN_MAX = 0.62;
/** The blades turn so far from the line in a stop, rad. */
const STOP_TURN = 1.3;

/** Lets the body go on for `dt` seconds. */
export function skate(s: Strider, go: Going, dt: number): void {
  const speed = Math.hypot(go.vx, go.vz);
  s.speed = speed;
  const way = speed > 0.3 ? Math.atan2(go.vx, go.vz) : 0;
  const k = 1 / Math.max(speed, 0.3);
  const gain = (go.ax * go.vx + go.az * go.vz) * k;
  const side = (go.ax * go.vz - go.az * go.vx) * k;
  const backwards = speed < 0.7 ? 0 : Math.abs(way) > (s.back > 0.5 ? 1.35 : 1.9) ? 1 : 0;
  s.back += (backwards - s.back) * toward(dt, 0.14);
  const line = speed < 0.5 ? 0 : wrap(way - (backwards ? Math.PI : 0));
  s.line += (clamp(line, -1.4, 1.4) - s.line) * toward(dt, 0.1);

  const braking = gain < -BRAKE_FROM && speed > 1.4 ? 1 : 0;
  if (braking && s.stop < 0.15)
    s.stopSide = Math.abs(s.line) > 0.15 ? Math.sign(s.line) : s.stopSide;
  s.stop += (braking - s.stop) * toward(dt, braking ? 0.09 : 0.2);
  s.snow = braking * s.stop * clamp(speed / 5, 0, 1);

  const starting = speed < 0.5 && Math.hypot(go.ax, go.az) > 0.8;
  const effort = starting ? 1 : clamp((gain + DRAG) / 1.5 + Math.abs(side) / 9, 0, 1);
  s.push += (effort * clamp(speed / 0.8, starting ? 1 : 0, 1) - s.push) * toward(dt, 0.28);
  const cross = clamp((Math.abs(side) - 1.8) / 3, 0, 1) * clamp((speed - 2) / 2, 0, 1);
  const turned = Math.sign(side) * cross * (1 - s.stop);
  s.cross += (turned - s.cross) * toward(dt, 0.2);
  const lean = speed > 1 ? clamp(Math.atan(side / GRAVITY), -LEAN_MAX, LEAN_MAX) : 0;
  s.lean += (lean - s.lean) * toward(dt, 0.13);
  s.phase = (s.phase + dt * mix(0.35, mix(1.35, 1.05, clamp(speed / 7, 0, 1)), s.push)) % 1;
}

const foot = { out: 0, on: 0, up: 0 };
/** Where a foot is in its cycle; `side` is 1 for the left one. */
function step(s: Strider, side: number, u: number): typeof foot {
  const over = Math.abs(s.cross);
  const turning = Math.sign(s.cross) === side ? INNER : OUTER;
  const reach = 0.3 + 0.7 * s.push;
  const moving = clamp(s.push * 1.6, 0, 1);
  const still = { out: 0.17, on: side * 0.05, up: 0 };
  for (const key of ['out', 'on', 'up'] as const) {
    const stride = mix(at(STRIDE[key], u), at(turning[key], u), over);
    const forwards = key === 'out' ? 0.09 + (stride - 0.09) * reach : stride * reach;
    const backwards = key === 'out' ? mix(0.2, at(ARCS.out, u), moving) : at(ARCS[key], u);
    foot[key] = mix(still[key], mix(forwards, backwards, s.back), moving);
  }
  return foot;
}

/** Puts the lower body where the strides take it, and leans the chest over it. */
export function poseStride(s: Strider, pose: IcePose): void {
  const { line, lean, push, back, stop } = s;
  const [sin, cos] = [Math.sin(line), Math.cos(line)];
  const pace = clamp(s.speed / 8, 0, 1);
  const rate = mix(0.35, 1.1, push);
  const wing = s.stopSide * stop;
  for (const [i, blade] of pose.skates.entries()) {
    const side = i ? -1 : 1;
    const u = s.phase + (i ? 0.5 : 0);
    const { out, on, up } = step(s, side, u);
    const next = step(s, side, u + 1 / SAMPLES);
    const ahead = { x: next.out - out, z: next.on - on };
    const going = (back > 0.5 ? -1 : 1) * Math.max(1.5, s.speed);
    const drift = (side * ahead.x * SAMPLES * rate) / (going + ahead.z * SAMPLES * rate);
    // In a stop both feet stand across the way, before the body.
    const wide = mix(out, 0.16, stop) * side;
    const far = mix(on, side * wing * 0.14 + 0.2, stop);
    blade.at[0] = cos * wide + sin * far;
    blade.at[1] = up * (1 - stop);
    blade.at[2] = cos * far - sin * wide;
    const stride = u - Math.floor(u);
    const open = back > 0.5 ? 0 : clamp(1 - Math.abs(stride - 0.55) / 0.3, 0, 1) * push * 0.45;
    const turn = clamp(Math.atan(drift), -0.5, 0.5) + side * open * (1 - Math.abs(s.cross));
    blade.yaw = line + mix(s.speed < 0.6 ? side * 0.16 : turn, wing * STOP_TURN, stop);
    blade.pitch = up > 0.01 ? up * 3.2 * (stride < 0.8 ? 1 : 0.2) : 0;
    blade.roll = mix(side * (Math.abs(out) - 0.1) * 0.7 - lean, 0.25 * Math.sign(wing), stop);
    blade.flare = 0;
  }
  // The weight rides over the foot that glides.
  const sway = Math.cos(2 * Math.PI * (s.phase - 0.14)) * push * (1 - 0.6 * back);
  const low = 0.99 - 0.07 * Math.min(1, s.speed / 2) - 0.07 * push - 0.03 * pace - 0.1 * stop;
  const aside = 0.075 * sway + Math.sin(lean) * 0.8;
  const behind = -0.1 - 0.05 * push - 0.2 * stop + 0.05 * back;
  pose.hips[0] = cos * aside + sin * behind;
  pose.hips[1] = low * Math.cos(lean * 0.8);
  pose.hips[2] = cos * behind - sin * aside;
  pose.hipLean[0] = line * 0.7 + wing * 0.9 + sway * 0.16 * (1 - back);
  pose.hipLean[1] = 0.28 + 0.12 * push - 0.2 * stop;
  pose.hipLean[2] = -lean * 0.9 - sway * 0.05;
  pose.chestLean[0] = line * 0.25 + wing * 0.25 - sway * 0.2 * (1 - back);
  pose.chestLean[1] = 0.5 + 0.28 * push * (1 - back) + 0.1 * pace - 0.15 * back - 0.25 * stop;
  pose.chestLean[2] = -lean * 0.6 + sway * 0.06;
}
