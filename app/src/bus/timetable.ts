// Where every bus is at any moment: a pure function of the time, so that all who ask at the same
// time see the same buses, and a bus nobody sees costs nothing.
import { createPath, type Path } from './path';
import type { BusKind, BusRoute, RouteStop } from './types';

export const DWELL_S = 16;
export const TERMINAL_DWELL_S = 40;
/** A bus is wanted this often, s. */
export const HEADWAY_S: Record<BusKind, number> = { city: 150, intercity: 180 };
/** The doors open this long after stopping and shut this long before leaving, s. */
export const DOOR_DELAY_S = 1;
export const DOOR_S = 1.2;
const ACCEL_MPS2 = 1;
const BRAKE_MPS2 = 1.2;
const LATERAL_MPS2 = 1.3;
const SAMPLE_M = 5;
/** Nothing is driven slower than this, m/s. */
const CRAWL_MPS = 2;

export interface BusState {
  /** Distance along the loop, m. */
  s: number;
  speed: number;
  /** Index into `route.stops` of the stop it stands at, or null. */
  stop: number | null;
  /** Index of the stop it drives to, or stands at. */
  next: number;
  /** 0 shut … 1 open. */
  doors: number;
  /** Seconds until it leaves the stop, or arrives at the next one. */
  left: number;
}

interface Leg {
  from: number;
  length: number;
  /** Time since leaving, s, and speed at every `step` metres. */
  times: Float64Array;
  speeds: Float64Array;
  step: number;
}

export interface Line {
  route: BusRoute;
  path: Path;
  cycle: number;
  buses: number;
  headway: number;
  state(bus: number, time: number): BusState;
  /** Seconds until some bus next stands at stop entry `index`; 0 while one is there. */
  nextAt(index: number, time: number): { bus: number; seconds: number };
}

function buildLeg(path: Path, from: number, to: number): Leg {
  const length = to - from;
  const count = Math.max(1, Math.ceil(length / SAMPLE_M));
  const step = length / count;
  const speeds = new Float64Array(count + 1);
  for (let i = 1; i < count; i++) {
    const s = from + i * step;
    const a = path.pose(s - step).yaw;
    const b = path.pose(s + step).yaw;
    const turn = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
    const corner = turn > 1e-3 ? Math.sqrt((LATERAL_MPS2 * 2 * step) / turn) : Infinity;
    speeds[i] = Math.max(CRAWL_MPS, Math.min(path.limit(s), corner));
  }
  for (let i = 1; i <= count; i++)
    speeds[i] = Math.min(speeds[i]!, Math.sqrt(speeds[i - 1]! ** 2 + 2 * ACCEL_MPS2 * step));
  for (let i = count - 1; i >= 0; i--)
    speeds[i] = Math.min(speeds[i]!, Math.sqrt(speeds[i + 1]! ** 2 + 2 * BRAKE_MPS2 * step));
  const times = new Float64Array(count + 1);
  for (let i = 1; i <= count; i++)
    times[i] = times[i - 1]! + (2 * step) / Math.max(0.1, speeds[i - 1]! + speeds[i]!);
  return { from, length, times, speeds, step };
}

const dwellOf = (stop: RouteStop): number => (stop.terminal ? TERMINAL_DWELL_S : DWELL_S);

const doorsAt = (since: number, dwell: number): number => {
  const open = (since - DOOR_DELAY_S) / DOOR_S;
  const shut = (dwell - DOOR_DELAY_S - since) / DOOR_S;
  return Math.max(0, Math.min(1, open, shut));
};

export function createLine(route: BusRoute): Line {
  const path = createPath(route.points);
  const { stops } = route;
  const legs = stops.map((stop, i) => {
    const to = i + 1 < stops.length ? stops[i + 1]!.s : path.length + stops[0]!.s;
    return buildLeg(path, stop.s, to);
  });
  /** When a bus of phase 0 arrives at each stop. */
  const arrivals: number[] = [];
  let cycle = 0;
  stops.forEach((stop, i) => {
    arrivals.push(cycle);
    cycle += dwellOf(stop) + legs[i]!.times.at(-1)!;
  });
  const buses = Math.max(1, Math.ceil(cycle / HEADWAY_S[route.kind]));
  const headway = cycle / buses;
  const mod = (value: number): number => ((value % cycle) + cycle) % cycle;
  const phaseOf = (bus: number, time: number): number => mod(time + bus * headway);

  const state = (bus: number, time: number): BusState => {
    const phase = phaseOf(bus, time);
    let i = stops.length - 1;
    while (i > 0 && arrivals[i]! > phase) i--;
    const since = phase - arrivals[i]!;
    const dwell = dwellOf(stops[i]!);
    if (since < dwell)
      return {
        s: stops[i]!.s,
        speed: 0,
        stop: i,
        next: i,
        doors: doorsAt(since, dwell),
        left: dwell - since,
      };
    const leg = legs[i]!;
    const t = since - dwell;
    let low = 0;
    let high = leg.times.length - 2;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (leg.times[mid]! <= t) low = mid;
      else high = mid - 1;
    }
    // Even acceleration inside a sample.
    const span = leg.times[low + 1]! - leg.times[low]!;
    const share = Math.min(1, (t - leg.times[low]!) / span);
    const v0 = leg.speeds[low]!;
    const v1 = leg.speeds[low + 1]!;
    const along = v0 + v1 > 0 ? (2 * v0 * share + (v1 - v0) * share * share) / (v0 + v1) : share;
    return {
      s: (leg.from + (low + along) * leg.step) % path.length,
      speed: v0 + (v1 - v0) * share,
      stop: null,
      next: (i + 1) % stops.length,
      doors: 0,
      left: leg.times.at(-1)! - t,
    };
  };

  return {
    route,
    path,
    cycle,
    buses,
    headway,
    state,
    nextAt(index, time) {
      let best = { bus: 0, seconds: Infinity };
      for (let bus = 0; bus < buses; bus++) {
        const since = mod(phaseOf(bus, time) - arrivals[index]!);
        const seconds = since < dwellOf(stops[index]!) ? 0 : cycle - since;
        if (seconds < best.seconds) best = { bus, seconds };
      }
      return best;
    },
  };
}
