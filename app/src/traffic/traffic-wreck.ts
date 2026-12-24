// A traffic car that was hit: it leaves its lane, slides and spins until friction stops it, bounces
// off houses and keeps its dents. Pure; `collide` is the city collision, if there is one.
import type { BodyTable } from './traffic-bodies';
import type { TrafficCar } from './traffic-car';

/** What a crash does to a car: velocity after it (m/s), yaw rate (rad/s), damage 0…1. */
export interface TrafficHit {
  vx: number;
  vz: number;
  spin: number;
  damage: number;
  /** Middle of the blow in car axes, m; without it a front corner is hit. */
  dentX?: number;
  dentZ?: number;
}

/** Pushes a circle out of buildings and parked cars. */
export type CollideCircle = (
  x: number,
  z: number,
  radius: number,
) => { x: number; z: number; hit: boolean };

/** Deceleration of tyres dragged along their axis and across it, m/s². */
const ROLL_BRAKE_MPS2 = 3.6;
const SLIDE_BRAKE_MPS2 = 7.5;
/** Loss of yaw rate, rad/s². */
const SPIN_BRAKE_RPS2 = 3.2;
const MAX_SPIN_RPS = 7;
const MAX_SPEED_MPS = 32;
/** Speed kept when bouncing off a wall. */
const BOUNCE = 0.25;
/** Turn a wall gives to a car it stops at one end, rad per m of push. */
const WALL_TWIST = 0.9;
/** Longest slide step, m: a wreck must not jump through a wall. */
const MAX_STEP_M = 0.6;
/** A wreck slower than this no longer pushes others, m/s. */
const PUSH_SPEED_MPS = 1.5;
/** Shares of the velocity in a chain crash. */
const PUSH_GIVES = 0.6;
const PUSH_KEEPS = 0.4;
const PUSH_DAMAGE = 0.35;
const PUSH_SPIN = 0.12;

export function startWreck(car: TrafficCar, hit: TrafficHit): void {
  const finite = (value: number): number => (Number.isFinite(value) ? value : 0);
  const speed = Math.hypot(finite(hit.vx), finite(hit.vz));
  const scale = speed > MAX_SPEED_MPS ? MAX_SPEED_MPS / speed : 1;
  car.wrecked = true;
  car.held = false;
  car.vx = finite(hit.vx) * scale;
  car.vz = finite(hit.vz) * scale;
  car.spin = Math.min(Math.max(finite(hit.spin), -MAX_SPIN_RPS), MAX_SPIN_RPS);
  car.damage = Math.min(Math.max(car.damage, finite(hit.damage)), 1);
  car.unseen = 0;
  // A push that does no damage leaves the dents where they are.
  if (!(hit.damage > 0)) return;
  car.dentX = hit.dentX;
  car.dentZ = hit.dentZ;
}

/** Keeps one end of the car (`side` ±1 along the heading) out of the walls. */
function keepOut(car: TrafficCar, side: 1 | -1, collide: CollideCircle): void {
  const radius = car.width / 2;
  const arm = (car.length / 2 - radius) * side;
  const hx = -Math.sin(car.yaw);
  const hz = -Math.cos(car.yaw);
  const x = car.x + hx * arm;
  const z = car.z + hz * arm;
  const free = collide(x, z, radius);
  if (!free.hit) return;
  const px = free.x - x;
  const pz = free.z - z;
  const push = Math.hypot(px, pz);
  car.x += px;
  car.z += pz;
  if (push < 1e-6) return;
  const nx = px / push;
  const nz = pz / push;
  const into = car.vx * nx + car.vz * nz;
  if (into < 0) {
    car.vx -= nx * into * (1 + BOUNCE);
    car.vz -= nz * into * (1 + BOUNCE);
    // Yaw grows towards the left of the heading: the push turns the car round its other end.
    const lever = side * (hz * nx - hx * nz);
    car.spin += Math.max(Math.min(lever * -into * WALL_TWIST, 2), -2);
  }
}

/** One step of the slide; true while the wreck moves. */
export function slideWreck(car: TrafficCar, dt: number, collide: CollideCircle | null): boolean {
  const speed = Math.hypot(car.vx, car.vz);
  if ((speed === 0 && car.spin === 0) || !(dt > 0)) return false;
  const steps = Math.max(1, Math.ceil((speed * dt) / MAX_STEP_M));
  const step = dt / steps;
  for (let i = 0; i < steps; i++) {
    car.x += car.vx * step;
    car.z += car.vz * step;
    car.yaw += car.spin * step;
    if (collide) {
      keepOut(car, 1, collide);
      keepOut(car, -1, collide);
    }
    const hx = -Math.sin(car.yaw);
    const hz = -Math.cos(car.yaw);
    const now = Math.hypot(car.vx, car.vz);
    if (now > 0) {
      const across = Math.abs((car.vz * hx - car.vx * hz) / now);
      const brake = ROLL_BRAKE_MPS2 + (SLIDE_BRAKE_MPS2 - ROLL_BRAKE_MPS2) * across;
      const keep = Math.max(0, 1 - (brake * step) / now);
      car.vx *= keep;
      car.vz *= keep;
    }
    car.spin -= Math.sign(car.spin) * Math.min(SPIN_BRAKE_RPS2 * step, Math.abs(car.spin));
  }
  car.currentSpeed = Math.hypot(car.vx, car.vz);
  return true;
}

/**
 * A sliding wreck that runs into another traffic car passes a part of its motion on.
 * `bodies` holds the footprints of this step, slot by slot like `cars`.
 */
export function pushOthers(cars: readonly TrafficCar[], index: number, bodies: BodyTable): void {
  const car = cars[index]!;
  const speed = Math.hypot(car.vx, car.vz);
  if (speed < PUSH_SPEED_MPS) return;
  for (let i = 0; i < cars.length; i++) {
    const other = cars[i]!;
    if (i === index || !other.active || !bodies.overlap(index, i)) continue;
    const dx = other.x - car.x;
    const dz = other.z - car.z;
    // Only what it runs into: neither the car behind nor one that is already being pushed ahead.
    const closing = (car.vx - bodies.vx[i]!) * dx + (car.vz - bodies.vz[i]!) * dz;
    if (dx * car.vx + dz * car.vz <= 0 || closing <= 0) continue;
    const side = Math.sign(dx * car.vz - dz * car.vx) || 1;
    startWreck(other, {
      vx: car.vx * PUSH_GIVES,
      vz: car.vz * PUSH_GIVES,
      spin: side * speed * PUSH_SPIN,
      damage: Math.min(PUSH_DAMAGE * car.damage + speed / MAX_SPEED_MPS, 1),
    });
    car.vx *= PUSH_KEEPS;
    car.vz *= PUSH_KEEPS;
    return;
  }
}
