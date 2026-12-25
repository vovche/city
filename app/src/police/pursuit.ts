// A police car follows the way the player has driven: what one car could pass, another can. Pure.

export interface TrailPoint {
  x: number;
  z: number;
}

export interface Chaser {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  /** Number of the next trail point to drive to. */
  next: number;
}

/** Distance between two remembered points, m. */
const SPACING_M = 3;
const KEPT = 400;
/** A new police car starts this far behind the player along the trail, m. */
const START_BEHIND_M = 45;
/** It stops this near to the player, m. */
export const STOP_SHORT_M = 5;
const ACCEL_MPS2 = 8;

export interface Trail {
  add(x: number, z: number): void;
  /** A car at the given place in the queue; null while the trail is too short. */
  start(place: number): Chaser | null;
  drive(car: Chaser, target: TrailPoint, topMps: number, dt: number): void;
  clear(): void;
}

export function createTrail(): Trail {
  let points: TrailPoint[] = [];
  /** Number of `points[0]`. */
  let first = 0;
  const at = (n: number): TrailPoint | undefined => points[n - first];

  return {
    add(x, z) {
      const last = points[points.length - 1];
      if (last && Math.hypot(x - last.x, z - last.z) < SPACING_M) return;
      // A jump across the city starts a new trail.
      if (last && Math.hypot(x - last.x, z - last.z) > SPACING_M * 10) points = [];
      points.push({ x, z });
      if (points.length > KEPT) {
        points.shift();
        first++;
      }
    },
    start(place) {
      const back = Math.ceil((START_BEHIND_M * (1 + place * 0.5)) / SPACING_M);
      const index = points.length - 1 - back;
      if (index < 0) return null;
      const from = points[index]!;
      const to = points[index + 1]!;
      const yaw = Math.atan2(from.x - to.x, from.z - to.z);
      return { x: from.x, z: from.z, yaw, speed: 0, next: first + index + 1 };
    },
    drive(car, target, topMps, dt) {
      const gap = Math.hypot(target.x - car.x, target.z - car.z);
      // Brakes in time to stop short of the target.
      const room = Math.max(0, gap - STOP_SHORT_M);
      const wanted = Math.min(topMps, Math.sqrt(2 * ACCEL_MPS2 * room));
      car.speed += Math.max(-2 * ACCEL_MPS2 * dt, Math.min(ACCEL_MPS2 * dt, wanted - car.speed));
      let left = car.speed * dt;
      car.next = Math.max(car.next, first);
      while (left > 0) {
        const to = at(car.next);
        if (!to) return;
        const far = Math.hypot(to.x - car.x, to.z - car.z);
        if (far > 0.01) car.yaw = Math.atan2(car.x - to.x, car.z - to.z);
        if (far > left) {
          car.x += ((to.x - car.x) / far) * left;
          car.z += ((to.z - car.z) / far) * left;
          return;
        }
        car.x = to.x;
        car.z = to.z;
        car.next++;
        left -= far;
      }
    },
    clear() {
      first += points.length;
      points = [];
    },
  };
}

/** Drives along a way by road and stops at its end; never onto `wet` ground. */
export function driveWay(
  car: Chaser,
  way: TrailPoint[],
  topMps: number,
  dt: number,
  wet: (x: number, z: number) => boolean,
): void {
  const end = way[way.length - 1];
  if (!end) return void (car.speed = 0);
  let left = 0;
  let from: TrailPoint = car;
  for (const to of way) {
    left += Math.hypot(to.x - from.x, to.z - from.z);
    from = to;
  }
  const wanted = Math.min(topMps, Math.sqrt(2 * ACCEL_MPS2 * left));
  car.speed += Math.max(-2 * ACCEL_MPS2 * dt, Math.min(ACCEL_MPS2 * dt, wanted - car.speed));
  let go = car.speed * dt;
  while (go > 0 && way[0]) {
    const to = way[0];
    const far = Math.hypot(to.x - car.x, to.z - car.z);
    const share = far > go ? go / far : 1;
    const x = car.x + (to.x - car.x) * share;
    const z = car.z + (to.z - car.z) * share;
    if (wet(x, z)) return void (car.speed = 0);
    if (far > 0.5) car.yaw = Math.atan2(car.x - to.x, car.z - to.z);
    car.x = x;
    car.z = z;
    go -= far * share;
    if (share === 1) way.shift();
  }
}
