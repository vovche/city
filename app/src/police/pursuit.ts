// A police car follows the way the player has driven: what one car could pass, another can. Turns are
// rounded and taken slower, see smooth-way.ts. Pure.
import {
  cornerSpeed,
  createLine,
  headingAt,
  MAX_YAW_RATE,
  pointOn,
  smoothAt,
  turnToward,
  type Line,
  type Point,
} from './smooth-way';

export type TrailPoint = Point;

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
const ACCEL_MPS2 = 8;

/**
 * One step along `line`, braking to stop `room` metres on and before turns. `blocked` ground is
 * never entered.
 */
function advance(
  car: Chaser,
  line: Line,
  topMps: number,
  room: number,
  dt: number,
  blocked?: (x: number, z: number) => boolean,
): void {
  const wanted = Math.min(
    cornerSpeed(line, car.s, topMps),
    Math.sqrt(2 * ACCEL_MPS2 * Math.max(0, room)),
  );
  car.speed += Math.max(-2 * ACCEL_MPS2 * dt, Math.min(ACCEL_MPS2 * dt, wanted - car.speed));
  const s = Math.min(line.end, car.s + car.speed * dt);
  const to = smoothAt(line, s);
  if (blocked?.(to.x, to.z)) return void (car.speed = 0);
  if (s > car.s) {
    const heading = headingAt(line, s);
    if (heading !== null) car.yaw = turnToward(car.yaw, heading, MAX_YAW_RATE * dt);
  }
  car.s = s;
  car.x = to.x;
  car.z = to.z;
}

export interface Trail {
  add(x: number, z: number): void;
  /** A car at the given place in the queue; null while the trail is too short. */
  start(place: number): Chaser | null;
  drive(car: Chaser, target: TrailPoint, topMps: number, dt: number): void;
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
    drive(car, target, topMps, dt) {
      if (points.length < 2) return void (car.speed = 0);
      car.s = Math.max(car.s, line.start);
      // Brakes in time to stop short of the target.
      const gap = Math.hypot(target.x - car.x, target.z - car.z);
      advance(car, line, topMps, gap - STOP_SHORT_M, dt);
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

/** Drives along a road from `roadFrom` and stops at its end; never onto `wet` ground. */
export function driveWay(
  car: Chaser,
  road: Line | null,
  topMps: number,
  dt: number,
  wet: (x: number, z: number) => boolean,
): void {
  if (!road) return void (car.speed = 0);
  advance(car, road, topMps, road.end - car.s, dt, wet);
}
