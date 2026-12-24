// Road polylines of `drive.json`: reading, sampling with rounded corners, a seeded PRNG. Pure.

export interface TrafficPoint {
  x: number;
  z: number;
}

export interface Road {
  kind: string;
  points: TrafficPoint[];
  /** Distance from the first point to each point, m. */
  cumulative: number[];
  length: number;
}

export interface RoadSample extends TrafficPoint {
  /** Unit direction of travel from the first point to the last. */
  fx: number;
  fz: number;
}

/** Consecutive OSM vertices closer than this are one point, m. */
const MIN_SEGMENT_M = 0.05;
/** A corner is rounded over at most this much road on either side of its vertex, m. */
export const CORNER_REACH_M = 8;

export function buildRoad(kind: string, points: TrafficPoint[]): Road {
  const cumulative = [0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    cumulative.push(cumulative[i - 1]! + Math.hypot(b.x - a.x, b.z - a.z));
  }
  return { kind, points, cumulative, length: cumulative[cumulative.length - 1]! };
}

function readRoad(row: unknown): Road | null {
  if (!Array.isArray(row) || row.length < 2) return null;
  const kind: unknown = row[0];
  const rawPoints: unknown = row[1];
  if (typeof kind !== 'string' || !Array.isArray(rawPoints)) return null;
  const points: TrafficPoint[] = [];
  for (const item of rawPoints) {
    if (!Array.isArray(item) || item.length < 2) continue;
    const x: unknown = item[0];
    const z: unknown = item[1];
    if (typeof x !== 'number' || typeof z !== 'number') continue;
    if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
    const last = points[points.length - 1];
    if (last && Math.hypot(x - last.x, z - last.z) < MIN_SEGMENT_M) continue;
    points.push({ x, z });
  }
  return points.length < 2 ? null : buildRoad(kind, points);
}

/** Tolerant `roads` reader: malformed rows and duplicate points become null / are dropped. */
export function readRoadRows(value: unknown): (Road | null)[] {
  return Array.isArray(value) ? value.map(readRoad) : [];
}

/** Index of the segment that holds `distance`. */
function segmentAt(road: Road, distance: number): number {
  let low = 0;
  let high = road.cumulative.length - 2;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (road.cumulative[middle]! <= distance) low = middle;
    else high = middle - 1;
  }
  return low;
}

/**
 * Writes the centre-line point and unit forward at `distance` into `out`, clamped to the road.
 * Every inner vertex is replaced by a parabola between the points `reach` metres before and
 * after it (at most half a segment), so heading and position are continuous.
 */
export function sampleRoad(road: Road, distance: number, out: RoadSample): void {
  const { points, cumulative } = road;
  const clamped = Math.min(Math.max(distance, 0), road.length);
  const index = segmentAt(road, clamped);
  const a = points[index]!;
  const b = points[index + 1]!;
  const start = cumulative[index]!;
  const segment = cumulative[index + 1]! - start;
  const ux = (b.x - a.x) / segment;
  const uz = (b.z - a.z) / segment;
  const along = clamped - start;
  out.x = a.x + ux * along;
  out.z = a.z + uz * along;
  out.fx = ux;
  out.fz = uz;
  // The nearer vertex rounds this point, if it is an inner one.
  const nextHalf = along > segment / 2;
  const vertex = nextHalf ? index + 1 : index;
  if (vertex === 0 || vertex === points.length - 1) return;
  const otherStart = nextHalf ? index + 1 : index - 1;
  const otherSegment = cumulative[otherStart + 1]! - cumulative[otherStart]!;
  const reach = Math.min(CORNER_REACH_M, segment / 2, otherSegment / 2);
  const offset = nextHalf ? along - segment : along;
  if (Math.abs(offset) >= reach) return;
  const c = points[otherStart]!;
  const d = points[otherStart + 1]!;
  const wx = (d.x - c.x) / otherSegment;
  const wz = (d.z - c.z) / otherSegment;
  // Directions into and out of the vertex.
  const ix = nextHalf ? ux : wx;
  const iz = nextHalf ? uz : wz;
  const ox = nextHalf ? wx : ux;
  const oz = nextHalf ? wz : uz;
  const t = (offset + reach) / (2 * reach);
  const v = points[vertex]!;
  const before = -reach * (1 - t) * (1 - t);
  const after = reach * t * t;
  out.x = v.x + ix * before + ox * after;
  out.z = v.z + iz * before + oz * after;
  const fx = ix * (1 - t) + ox * t;
  const fz = iz * (1 - t) + oz * t;
  const length = Math.hypot(fx, fz);
  // A hairpin cancels the blend; the segment's own direction is the safe fallback.
  if (length > 1e-6) {
    out.fx = fx / length;
    out.fz = fz / length;
  }
}

/** Convenience wrapper for tests and tools; per-frame code reuses one sample object. */
export function roadSampleAt(road: Road, distance: number): RoadSample {
  const out: RoadSample = { x: 0, z: 0, fx: 0, fz: 0 };
  sampleRoad(road, distance, out);
  return out;
}

/** State of a deterministic 32-bit PRNG (mulberry32). */
export interface Seeded {
  seed: number;
}

/** Next number in 0…1; the same seed always gives the same traffic. */
export function nextRandom(state: Seeded): number {
  state.seed = (state.seed + 0x6d2b79f5) >>> 0;
  let t = state.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
