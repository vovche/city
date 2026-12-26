// Rounded driving along a polyline: the position is a mean over a stretch of it, so corners become
// arcs, the heading turns without steps and a driver knows how much to slow down ahead. Pure.

export interface Point {
  x: number;
  z: number;
}

/** A way measured in metres from `start` to `end`. */
export interface Line {
  readonly start: number;
  readonly end: number;
  at(s: number): Point;
}

/** Half of the stretch a position is the mean of, m. */
const ROUND_M = 6;
const SAMPLES = 9;
/** Half of the chord the heading is taken from, m. */
const CHORD_M = 1;
/** Sideways acceleration a driver accepts in a turn, and braking before it, m/s². */
const TURN_MPS2 = 4;
const BRAKE_MPS2 = 5;
/** A car never crawls slower than this through a turn, m/s. */
const TURN_MIN_MPS = 3.5;
const AHEAD_M = 30;
const AHEAD_STEP_M = 3;
/** The fastest a car turns its nose, rad/s. */
export const MAX_YAW_RATE = 1.8;

/** The point at `s` on `points`, whose distances along the way are `marks`. */
export function pointOn(points: readonly Point[], marks: readonly number[], s: number): Point {
  let lo = 0;
  let hi = marks.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (marks[mid]! <= s) lo = mid;
    else hi = mid;
  }
  const a = points[lo]!;
  const b = points[hi]!;
  const length = marks[hi]! - marks[lo]!;
  const share = length > 0 ? Math.min(1, Math.max(0, (s - marks[lo]!) / length)) : 0;
  return { x: a.x + (b.x - a.x) * share, z: a.z + (b.z - a.z) * share };
}

export function createLine(points: readonly Point[]): Line {
  const marks = [0];
  for (let i = 1; i < points.length; i++)
    marks.push(
      marks[i - 1]! + Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.z - points[i - 1]!.z),
    );
  return { start: 0, end: marks[marks.length - 1]!, at: s => pointOn(points, marks, s) };
}

const clamp = (line: Line, s: number): number => Math.min(line.end, Math.max(line.start, s));

/** The rounded way at `s`; its ends stay where they are. */
export function smoothAt(line: Line, s: number): Point {
  const at = clamp(line, s);
  const half = Math.min(ROUND_M, at - line.start, line.end - at);
  if (half <= 0) return line.at(at);
  let x = 0;
  let z = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const p = line.at(at + half * ((2 * i) / (SAMPLES - 1) - 1));
    x += p.x;
    z += p.z;
  }
  return { x: x / SAMPLES, z: z / SAMPLES };
}

/** The game's yaw of the rounded way at `s`; null where the way has no direction. */
export function headingAt(line: Line, s: number): number | null {
  const at = Math.max(line.start + CHORD_M, Math.min(line.end - CHORD_M, s));
  const a = smoothAt(line, at - CHORD_M);
  const b = smoothAt(line, at + CHORD_M);
  return Math.hypot(b.x - a.x, b.z - a.z) < 1e-3 ? null : Math.atan2(a.x - b.x, a.z - b.z);
}

/** The shortest turn from one heading to another. */
export const turnBy = (from: number, to: number): number =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

export const turnToward = (from: number, to: number, most: number): number =>
  from + Math.max(-most, Math.min(most, turnBy(from, to)));

/** The speed at `s` that still lets the car slow for every turn ahead, at most `top`. */
export function cornerSpeed(line: Line, s: number, top: number): number {
  let speed = top;
  let before = headingAt(line, s);
  for (let d = AHEAD_STEP_M; d <= AHEAD_M && before !== null; d += AHEAD_STEP_M) {
    const next: number | null = headingAt(line, s + d);
    if (next === null) break;
    const bend = Math.abs(turnBy(before, next)) / AHEAD_STEP_M;
    if (bend > 0) {
      const inTurn = Math.max(TURN_MIN_MPS, Math.sqrt(TURN_MPS2 / bend));
      const braking = Math.max(0, d - AHEAD_STEP_M);
      speed = Math.min(speed, Math.sqrt(inTurn * inTurn + 2 * BRAKE_MPS2 * braking));
    }
    before = next;
  }
  return speed;
}
