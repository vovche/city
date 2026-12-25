// Where the things of a day stand: beside roads in different parts of the town and the villages
// round it, the same for everybody on the same date. Pure. The candidates (`spots.json`) are made
// offline by tools/quest-spots.ts, which knows the water; `placeSpots` finds them beside roads.

export interface Spot {
  x: number;
  z: number;
}

/** A candidate spot and the part of the town or the village it is in. */
export interface PoolSpot extends Spot {
  area: string;
}

type Road = readonly [string, readonly (readonly number[])[]];
/** Whether a circle of `radius` m at (x, z) is free of the town's solid things. */
export type Free = (x: number, z: number, radius: number) => boolean;

export const PLACING = {
  /** Ring round the anchor, m. */
  minM: 20,
  maxM: 260,
  /** Off the centre line, onto the verge, m. */
  asideM: 7,
  /** No nearer to any road's centre line, m. */
  clearM: 5.5,
  /** Between two candidates of one area, m. */
  apartM: 18,
  /** Room the thing itself needs, and the walker on the way to it, m. */
  bodyM: 1.2,
  wayM: 0.35,
} as const;

export const SPREAD = {
  /** Distance of the next thing from the previous one, m, taken in turn: near, then further. */
  legsM: [
    [300, 1200],
    [1200, 2800],
    [800, 2200],
    [2500, 5000],
  ],
  /** No two things of a day nearer than this, m. */
  apartM: 500,
  /** The goal (table, tree, mailbox) is back near the start, m. */
  goalM: [200, 900],
  /** Money for every kilometre of the shortest route from the start, ₴. */
  payPerKm: 8,
  payRounding: 5,
} as const;

/** Candidates every so many metres along a road. */
const STRIDE_M = 9;

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function toSegment(p: Spot, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const length = dx * dx + dz * dz;
  const t = length ? Math.min(1, Math.max(0, ((p.x - ax) * dx + (p.z - az) * dz) / length)) : 0;
  return Math.hypot(p.x - ax - dx * t, p.z - az - dz * t);
}

/** Nothing solid, such as a yard fence, between the road and the spot. */
function reachable(from: Spot, to: Spot, free: Free): boolean {
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / PLACING.wayM);
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    if (!free(from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t, PLACING.wayM))
      return false;
  }
  return free(to.x, to.z, PLACING.bodyM);
}

/**
 * `count` spots beside the roads round `anchor`, in an order seeded by `seed`. `free` says whether
 * the town has room there. Fewer spots come back when the surroundings have no room.
 */
export function placeSpots(
  seed: string,
  anchor: Spot,
  roads: readonly Road[],
  count: number,
  free: Free,
  maxM: number = PLACING.maxM,
): Spot[] {
  const reach = maxM + 30;
  const segments: [number, number, number, number][] = [];
  const candidates: (Spot & { from: Spot; order: number })[] = [];
  for (const [, points] of roads) {
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1] as [number, number];
      const [bx, bz] = points[i] as [number, number];
      if (toSegment(anchor, ax, az, bx, bz) > reach) continue;
      segments.push([ax, az, bx, bz]);
      const length = Math.hypot(bx - ax, bz - az);
      for (let at = STRIDE_M / 2; at < length; at += STRIDE_M) {
        for (const side of [-1, 1]) {
          const x = ax + ((bx - ax) * at - (bz - az) * side * PLACING.asideM) / length;
          const z = az + ((bz - az) * at + (bx - ax) * side * PLACING.asideM) / length;
          const away = Math.hypot(x - anchor.x, z - anchor.z);
          if (away < PLACING.minM || away > maxM) continue;
          const from = { x: ax + ((bx - ax) * at) / length, z: az + ((bz - az) * at) / length };
          candidates.push({ x, z, from, order: hash(`${seed} ${x.toFixed(1)} ${z.toFixed(1)}`) });
        }
      }
    }
  }
  candidates.sort((a, b) => a.order - b.order || a.x - b.x || a.z - b.z);
  const taken: Spot[] = [];
  for (const { x, z, from } of candidates) {
    if (taken.length >= count) break;
    if (taken.some(t => Math.hypot(t.x - x, t.z - z) < PLACING.apartM)) continue;
    if (segments.some(s => toSegment({ x, z }, ...s) < PLACING.clearM)) continue;
    if (reachable(from, { x, z }, free)) taken.push({ x, z });
  }
  return taken;
}

const apart = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * The spots of one day: `steps` things in different areas, each a leg further, then (with `goal`)
 * the place to bring them to, near the start. The same seed always gives the same spots.
 */
export function pickSpots(
  seed: string,
  start: Spot,
  pool: readonly PoolSpot[],
  steps: number,
  goal: boolean,
): PoolSpot[] {
  const shuffled = pool
    .map(spot => ({ spot, order: hash(`${seed} ${spot.x} ${spot.z}`) }))
    .sort((a, b) => a.order - b.order || a.spot.x - b.spot.x || a.spot.z - b.spot.z)
    .map(entry => entry.spot);
  const taken: PoolSpot[] = [];
  const fresh = (spot: PoolSpot): boolean =>
    taken.every(t => t.area !== spot.area && apart(t, spot) >= SPREAD.apartM);
  /** The first fitting spot; with none, the one that misses the leg the least. */
  const choose = (from: Spot, [min, max]: readonly number[]): PoolSpot | null => {
    let best: PoolSpot | null = null;
    let miss = Infinity;
    for (const spot of shuffled) {
      if (!fresh(spot)) continue;
      const away = apart(from, spot);
      const off = Math.max(min! - away, away - max!, 0);
      if (off < miss) [best, miss] = [spot, off];
      if (off === 0) break;
    }
    return best;
  };
  let from = start;
  for (let i = 0; i < steps; i++) {
    const next = choose(from, SPREAD.legsM[i % SPREAD.legsM.length]!);
    if (!next) break;
    taken.push(next);
    from = next;
  }
  if (goal) {
    const home = choose(start, SPREAD.goalM);
    if (home) taken.push(home);
  }
  return taken;
}

/** Length of the walk from the start through the things, nearest first, the goal last, m. */
export function routeM(start: Spot, spots: readonly Spot[], goal: boolean): number {
  const left = spots.slice(0, goal ? -1 : undefined);
  let at = start;
  let total = 0;
  while (left.length) {
    let best = 0;
    left.forEach((spot, i) => {
      if (apart(at, spot) < apart(at, left[best]!)) best = i;
    });
    const [next] = left.splice(best, 1);
    total += apart(at, next!);
    at = next!;
  }
  if (goal && spots.length) total += apart(at, spots.at(-1)!);
  return total;
}

/** The extra money for the way, ₴. */
export const roadPay = (metres: number): number =>
  Math.round(((metres / 1000) * SPREAD.payPerKm) / SPREAD.payRounding) * SPREAD.payRounding;
