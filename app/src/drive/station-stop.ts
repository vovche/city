// The stop of the city trains at the Okhtyrka station: where they stand, and how they brake and
// pull away. The speed depends only on the place along the route, so every player of a room sees
// the train at the same spot whatever their frame rate is. Pure.
import type { TrainRoute } from './rail-routes';

const TRAIN_SPEED = 14;
/** Braking and pulling away, m/s². */
const ACCELERATION = 0.6;
/** The train slows down this long before the stop and is at full speed again as far after it, m. */
const BRAKING_M = TRAIN_SPEED ** 2 / (2 * ACCELERATION);
/** How long it stands. No timetable of the real station is known: this is made up, s. */
export const STOP_S = 24;
/** The doors close and the train leaves in the last seconds of the stop, s. */
export const LEAVE_S = 3;
/** It leaves once the track is free this far ahead: beyond the nearest crossings, m. */
export const EXIT_M = 450;

/** The square root of the distance to the stop changes evenly with time. */
const ROOT_PER_S = Math.sqrt(ACCELERATION / 2);
const AT_STOP_M = 1e-5;

/** `ahead`: metres to the stop, negative behind it. */
export const atStop = (ahead: number): boolean => Math.abs(ahead) <= AT_STOP_M;

export const speedAt = (ahead: number): number =>
  Math.min(TRAIN_SPEED, Math.sqrt(2 * ACCELERATION * Math.abs(ahead)));

/** How far a train goes in `dt`; exactly `ahead` when that brings it to the stop. */
export function travelNearStop(ahead: number, dt: number): number {
  const full = TRAIN_SPEED * dt;
  if (Math.abs(ahead) >= BRAKING_M) return full;
  if (ahead > AT_STOP_M) {
    const root = Math.max(0, Math.sqrt(ahead) - ROOT_PER_S * dt);
    return root * root <= AT_STOP_M ? ahead : ahead - root * root;
  }
  const behind = Math.max(0, -ahead);
  return Math.min(full, (Math.sqrt(behind) + ROOT_PER_S * dt) ** 2 - behind);
}

/** The doors open and close in this time, s. */
const DOOR_S = 1.5;
/** 0 = shut, 1 = open; `pause`: seconds of the stop that are left. */
export const doorsAt = (pause: number): number =>
  Math.max(0, Math.min(1, (STOP_S - 1 - pause) / DOOR_S, (pause - 1) / DOOR_S));

/** The two sides of the station from which people can leave without crossing any track. */
export type StationSide = 'platform' | 'lane';
interface StationTrack {
  side: StationSide;
  /** On the track, abreast of the middle of the station building. */
  x: number;
  z: number;
  /** Where the doors look. */
  outX: number;
  outZ: number;
}
/** The first track at the platform of the building, and the last one at Stantsiinyi Lane. */
const TRACKS: readonly StationTrack[] = [
  { side: 'platform', x: 2101.6, z: -647.2, outX: -0.26, outZ: 0.965 },
  { side: 'lane', x: 2114.5, z: -686, outX: 0.285, outZ: -0.958 },
];
/** A route runs on a track when it comes this near to it, m. */
const ON_TRACK_M = 2;
/** Anything nearer passes through the station, m. */
const STATION_M = 60;

export interface StationStop extends StationTrack {
  /** Place along the route. */
  arc: number;
}

function nearestArc({ xyz, arc }: TrainRoute, x: number, z: number): { arc: number; far: number } {
  let least = Infinity;
  let at = 0;
  for (let i = 1; i < arc.length; i++) {
    const ax = xyz[i * 3 - 3]! - x;
    const az = xyz[i * 3 - 1]! - z;
    const dx = xyz[i * 3]! - x - ax;
    const dz = xyz[i * 3 + 2]! - z - az;
    const l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, -(ax * dx + az * dz) / l2));
    const far = (ax + dx * t) ** 2 + (az + dz * t) ** 2;
    if (far >= least) continue;
    least = far;
    at = arc[i - 1]! + Math.sqrt(l2) * t;
  }
  return { arc: at, far: Math.sqrt(least) };
}

/** Where the middle of the train stops; null when the route has no track with a way out. */
export function stationStop(route: TrainRoute): StationStop | null {
  for (const track of TRACKS) {
    const { arc, far } = nearestArc(route, track.x, track.z);
    if (far <= ON_TRACK_M) return { ...track, arc };
  }
  return null;
}

/** False for a route that passes through the station on a track between others. */
export const letsPeopleOut = (route: TrainRoute): boolean =>
  stationStop(route) !== null || nearestArc(route, TRACKS[0]!.x, TRACKS[0]!.z).far > STATION_M;
