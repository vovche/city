// Smoothed centre-line sampling for traffic: heading and lane offset blend across each vertex
// so a 90° corner turns over a few metres instead of snapping. Pure; no Babylon.
import type { Road, RoadSample } from './traffic-path';

/** The heading blends over this window centred on each vertex, m (clamped to half a segment). */
export const CORNER_SMOOTH_M = 3;

function segmentDirection(road: Road, index: number, out: { x: number; z: number }): void {
  const a = road.points[index]!;
  const b = road.points[index + 1]!;
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  out.x = length > 1e-9 ? (b.x - a.x) / length : 0;
  out.z = length > 1e-9 ? (b.z - a.z) / length : -1;
}

const prev = { x: 0, z: 0 };
const cur = { x: 0, z: 0 };
const next = { x: 0, z: 0 };

/**
 * Like `sampleRoad`, but the unit forward is a blend of the adjacent segments near vertices. The
 * point stays on the centre line, so position is continuous and heading changes over ≤ 3 m.
 */
export function sampleRoadSmooth(road: Road, distance: number, out: RoadSample): void {
  const clamped = Math.min(Math.max(distance, 0), road.length);
  let low = 0;
  let high = road.cumulative.length - 2;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (road.cumulative[middle]! <= clamped) low = middle;
    else high = middle - 1;
  }
  const a = road.points[low]!;
  const b = road.points[low + 1]!;
  const start = road.cumulative[low]!;
  const segment = road.cumulative[low + 1]! - start;
  const u = clamped - start;
  const t = segment > 1e-9 ? Math.min(Math.max(u / segment, 0), 1) : 0;
  out.x = a.x + (b.x - a.x) * t;
  out.z = a.z + (b.z - a.z) * t;
  segmentDirection(road, low, cur);
  let fx = cur.x;
  let fz = cur.z;
  const half = CORNER_SMOOTH_M / 2;
  if (low > 0) {
    const before = road.cumulative[low]! - road.cumulative[low - 1]!;
    const window = Math.min(half, before / 2, segment / 2);
    if (window > 1e-9 && u < window) {
      segmentDirection(road, low - 1, prev);
      const w = 0.5 + (0.5 * u) / window;
      fx = prev.x * (1 - w) + cur.x * w;
      fz = prev.z * (1 - w) + cur.z * w;
    }
  }
  if (low < road.points.length - 2) {
    const after = road.cumulative[low + 2]! - road.cumulative[low + 1]!;
    const window = Math.min(half, after / 2, segment / 2);
    const remaining = segment - u;
    if (window > 1e-9 && remaining < window) {
      segmentDirection(road, low + 1, next);
      const w = 0.5 - (0.5 * remaining) / window;
      fx = cur.x * (1 - w) + next.x * w;
      fz = cur.z * (1 - w) + next.z * w;
    }
  }
  const length = Math.hypot(fx, fz);
  // A hairpin cancels the blend; the current segment's direction is the safe fallback.
  out.fx = length > 1e-6 ? fx / length : cur.x;
  out.fz = length > 1e-6 ? fz / length : cur.z;
}
