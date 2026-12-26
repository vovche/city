import type { GroundBox } from '../drive/city-collision';
// A shoved car without a driver: it rolls a little along its wheels, scrubs sideways and stops.

/** Deceleration of a braked car along and across its wheels, m/s². */
const ROLL_MPS2 = 5;
const SCRUB_MPS2 = 9;
/** A turning body loses its spin at this rate, 1/s, plus a constant part, rad/s². */
const SPIN_DRAG_PER_S = 1.2;
const SPIN_STOP_RADPS2 = 1.2;
const REST_MPS = 0.05;
const REST_RADPS = 0.05;

export interface SlidingCar {
  x: number;
  z: number;
  /** Nose at −z, + = to the left, rad. */
  yaw: number;
  vx: number;
  vz: number;
  spin: number;
}

const towardsZero = (value: number, step: number): number =>
  Math.abs(value) <= step ? 0 : value - Math.sign(value) * step;

/** Moves the car for `dt`; false once it stands still. */
export function stepSlide(car: SlidingCar, dt: number): boolean {
  const sin = Math.sin(car.yaw);
  const cos = Math.cos(car.yaw);
  const along = towardsZero(-sin * car.vx - cos * car.vz, ROLL_MPS2 * dt);
  const across = towardsZero(cos * car.vx - sin * car.vz, SCRUB_MPS2 * dt);
  car.vx = -sin * along + cos * across;
  car.vz = -cos * along - sin * across;
  car.spin = towardsZero(car.spin * Math.exp(-SPIN_DRAG_PER_S * dt), SPIN_STOP_RADPS2 * dt);
  car.x += car.vx * dt;
  car.z += car.vz * dt;
  car.yaw += car.spin * dt;
  if (Math.hypot(car.vx, car.vz) > REST_MPS || Math.abs(car.spin) > REST_RADPS) return true;
  car.vx = car.vz = car.spin = 0;
  return false;
}

/** Longest slide step, s and m: a fast car must not jump through a wall. */
const MAX_STEP_S = 1 / 60;
const MAX_STEP_M = 0.5;
/** A sliding car as the walls see it, m, and the part of the speed they give back. */
const WALL_RADIUS_M = 1;
const WALL_BOUNCE = 0.25;

/** The part of the city collision a slide needs. */
export interface Walls {
  collideCircle(
    x: number,
    z: number,
    radius: number,
    skipRuntimeId?: number,
    buildingsOnly?: boolean,
  ): { x: number; z: number; hit: boolean };
  /** For a car: a fence it can break does not stop it. */
  collideCar?(
    x: number,
    z: number,
    radius: number,
    buildingsOnly?: boolean,
  ): { x: number; z: number; hit: boolean };
  /** A broken fence panel lets people through until it stands again. */
  openGap?(key: string, box: GroundBox): void;
  closeGap?(key: string): void;
}

/** Pushes the car out of the buildings; returns the speed it hit them with, m/s. */
function meetWalls(car: SlidingCar, walls: Walls): number {
  const free = walls.collideCar
    ? walls.collideCar(car.x, car.z, WALL_RADIUS_M, true)
    : walls.collideCircle(car.x, car.z, WALL_RADIUS_M, undefined, true);
  const depth = free.hit ? Math.hypot(free.x - car.x, free.z - car.z) : 0;
  if (depth < 1e-6) return 0;
  const nx = (free.x - car.x) / depth;
  const nz = (free.z - car.z) / depth;
  const into = -(car.vx * nx + car.vz * nz);
  car.x = free.x;
  car.z = free.z;
  if (into <= 0) return 0;
  car.vx += nx * into * (1 + WALL_BOUNCE);
  car.vz += nz * into * (1 + WALL_BOUNCE);
  return into;
}

/** One frame of a slide; false once the car stands. `onStep` gets the speed of a wall hit. */
export function slideCar(
  car: SlidingCar,
  dt: number,
  walls: Walls | null,
  onStep?: (wallHit: number) => void,
): boolean {
  const travel = Math.hypot(car.vx, car.vz) * dt;
  const steps = Math.max(1, Math.ceil(Math.max(dt / MAX_STEP_S, travel / MAX_STEP_M)));
  for (let i = 0; i < steps; i++) {
    const moving = stepSlide(car, dt / steps);
    onStep?.(walls ? meetWalls(car, walls) : 0);
    if (!moving) return false;
  }
  return true;
}
