// The loop of a route as a polyline to be asked by distance. Pure.
import type { BusRoute } from './types';

export interface PathPose {
  x: number;
  z: number;
  /** Yaw 0 looks to -z. */
  yaw: number;
}

export interface Path {
  length: number;
  /** The point at distance `s`, round the loop. */
  at(s: number): { x: number; z: number };
  pose(s: number): PathPose;
  /** Speed limit at `s`, m/s. */
  limit(s: number): number;
}

/** The heading is that of the chord this far to both sides, m: a bus turns as a long body does. */
const CHORD_M = 4;

export function createPath(points: BusRoute['points']): Path {
  const n = points.length;
  const starts = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % n]!;
    starts[i + 1] = starts[i]! + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const length = starts[n]!;
  const segment = (s: number): { i: number; t: number } => {
    const d = ((s % length) + length) % length;
    let low = 0;
    let high = n - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (starts[mid]! <= d) low = mid;
      else high = mid - 1;
    }
    const span = starts[low + 1]! - starts[low]!;
    return { i: low, t: span > 0 ? (d - starts[low]!) / span : 0 };
  };
  const at = (s: number): { x: number; z: number } => {
    const { i, t } = segment(s);
    const a = points[i]!;
    const b = points[(i + 1) % n]!;
    return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t };
  };
  return {
    length,
    at,
    pose(s) {
      const back = at(s - CHORD_M);
      const ahead = at(s + CHORD_M);
      const yaw = Math.atan2(back.x - ahead.x, back.z - ahead.z);
      return { ...at(s), yaw };
    },
    limit: s => points[segment(s).i]![2],
  };
}
