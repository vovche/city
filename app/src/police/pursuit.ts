// Pursuit supplies steering and pedals to the ordinary car simulation along a rounded route.
import {
  cornerSpeed,
  createLine,
  headingAt,
  pointOn,
  smoothAt,
  turnBy,
  type Line,
  type Point,
} from './smooth-way';

import type { DriveMode } from '../drive/drive';

export type TrailPoint = Point;
export type PursuitDrive = Pick<DriveMode, 'update' | 'pose'>;

export interface Chaser {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  /** Metres along the trail or the road it follows. */
  s: number;
}

/** Distance between two remembered points, m. */
const SPACING_M = 3;
const KEPT = 400;
/** A new police car starts this far behind the player along the trail, m. */
const START_BEHIND_M = 45;
/** It stops this near to the player, m. */
export const STOP_SHORT_M = 5;
/** Steering looks further ahead as speed rises. Progress is measured from the resolved pose. */
const LOOK_MIN_M = 2.6;
const LOOK_PER_MPS_S = 0.36;
const PROGRESS_STEP_M = 0.35;
const PROGRESS_PROBE_M = 3;
const BRAKE_MPS2 = 4.4;
const STOP_M = 0.45;
const PEDAL_PER_MPS = 0.52;
const STEER_PER_RAD = 2.5;

function follow(
  car: Chaser,
  drive: PursuitDrive,
  line: Line | null,
  topMps: number,
  room: number,
  dt: number,
): void {
  if (line) {
    car.s = Math.min(line.end, Math.max(car.s, line.start));
    let distance = Infinity;
    const end = Math.min(line.end, car.s + PROGRESS_PROBE_M);
    for (let s = car.s; s <= end; s += PROGRESS_STEP_M) {
      const point = smoothAt(line, s);
      const gap = Math.hypot(point.x - car.x, point.z - car.z);
      if (gap >= distance) break;
      car.s = s;
      distance = gap;
    }
  }
  const next = line ? smoothAt(line, car.s + LOOK_MIN_M + car.speed * LOOK_PER_MPS_S) : car;
  const far = Math.hypot(next.x - car.x, next.z - car.z);
  const angle = far > STOP_M ? turnBy(car.yaw, Math.atan2(car.x - next.x, car.z - next.z)) : 0;
  const roomM = line ? Math.min(room, line.end - car.s) : 0;
  const wanted =
    line && roomM > STOP_M && far > STOP_M
      ? Math.min(cornerSpeed(line, car.s, topMps), Math.sqrt(2 * BRAKE_MPS2 * (roomM - STOP_M))) *
        Math.max(0.22, Math.cos(angle))
      : 0;
  const clamp = (n: number): number => Math.max(-1, Math.min(1, n));
  const throttle = clamp((wanted - car.speed) * PEDAL_PER_MPS);
  drive.update(
    dt,
    throttle,
    clamp(-angle * STEER_PER_RAD),
    false,
    wanted === 0 || (car.speed < 0.5 && throttle < 0),
  );
  Object.assign(car, drive.pose());
}

export interface Trail {
  add(x: number, z: number): void;
  /** A car at the given place in the queue; null while the trail is too short. */
  start(place: number): Chaser | null;
  drive(car: Chaser, motor: PursuitDrive, target: TrailPoint, topMps: number, dt: number): void;
  clear(): void;
}

export function createTrail(): Trail {
  let points: TrailPoint[] = [];
  /** Metres from the beginning of all trails to every point. */
  let marks: number[] = [];
  let total = 0;
  const line: Line = {
    get start() {
      return marks[0] ?? total;
    },
    get end() {
      return total;
    },
    at: s => pointOn(points, marks, s),
  };
  const clear = (): void => {
    points = [];
    marks = [];
  };

  return {
    add(x, z) {
      const last = points[points.length - 1];
      const step = last ? Math.hypot(x - last.x, z - last.z) : 0;
      if (last && step < SPACING_M) return;
      // A jump across the city starts a new trail.
      if (step > SPACING_M * 10) clear();
      total += step;
      points.push({ x, z });
      marks.push(total);
      if (points.length > KEPT) {
        points.shift();
        marks.shift();
      }
    },
    start(place) {
      const s = total - START_BEHIND_M * (1 + place * 0.5);
      if (points.length < 2 || s < line.start) return null;
      const from = smoothAt(line, s);
      return { x: from.x, z: from.z, yaw: headingAt(line, s) ?? 0, speed: 0, s };
    },
    drive(car, motor, target, topMps, dt) {
      // Brakes in time to stop short of the target.
      const gap = Math.hypot(target.x - car.x, target.z - car.z);
      follow(car, motor, points.length >= 2 ? line : null, topMps, gap - STOP_SHORT_M, dt);
    },
    clear,
  };
}

/** A way by road from where the car is. */
export function roadFrom(car: Chaser, way: readonly TrailPoint[]): Line | null {
  const ahead = [...way];
  const [a, b] = ahead;
  // Already past the first point of the way: no turning back to it.
  if (a && b && (car.x - a.x) * (b.x - a.x) + (car.z - a.z) * (b.z - a.z) > 0) ahead.shift();
  if (ahead.length === 0) return null;
  car.s = 0;
  return createLine([{ x: car.x, z: car.z }, ...ahead]);
}

/** Follows the road from `roadFrom` and brakes at the end. */
export function driveWay(
  car: Chaser,
  motor: PursuitDrive,
  road: Line | null,
  topMps: number,
  dt: number,
  room = Infinity,
): void {
  follow(car, motor, road, topMps, room, dt);
}
