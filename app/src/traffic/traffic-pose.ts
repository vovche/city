// Where a traffic car stands and how it sits on the road: from its ribbon while it drives, from
// the surface under its wheels while it slides as a wreck. Pure; no allocation.
import { MAX_TILT_RAD } from '../drive/car-ground';
import type { TrafficCar } from './traffic-car';
import type { RoadHeight } from './traffic-height';
import { RIBBON_STEP_M, type Ribbon, type RibbonSample } from './traffic-ribbon';

/** Distance of an axle from the car centre, share of the length. */
export const AXLE_SHARE = 0.3;
/** Left and right wheels stand this far from the lane centre, m. */
const HALF_TRACK_M = 0.72;
/** Seconds between two readings of the surface under a car: tiles stream in under it. */
const SETTLE_S = 1;
const WHEEL_RADIUS_M = 0.3;
const MAX_STEER_RAD = 0.6;
/** Springs: tilt per m/s² of braking and of sideways acceleration, limits, and how fast, 1/s. */
const DIVE_RAD_PER_MPS2 = 0.006;
const LEAN_RAD_PER_MPS2 = 0.009;
const MAX_SPRING_RAD = 0.035;
const SPRING_RATE = 6;

/** A car leaves its lane at this angle at most (tangent), more steeply when it crawls, and eases
 * into it over this way, m. */
const SHIFT_SLOPE = 0.16;
const CRAWL_SHIFT_SLOPE = 0.5;
const CRAWL_MPS = 6;
const SHIFT_EASE_M = 3;

const front: RibbonSample = { x: 0, y: 0, z: 0, hx: 0, hz: -1, bank: 0 };
const rear: RibbonSample = { x: 0, y: 0, z: 0, hx: 0, hz: -1, bank: 0 };
const centre: RibbonSample = { x: 0, y: 0, z: 0, hx: 0, hz: -1, bank: 0 };

const clamp = (value: number, limit: number): number => Math.min(Math.max(value, -limit), limit);

/** Reads the road under one ribbon point; `from` is the height of the road next to it. */
export function probeRibbon(
  ribbon: Ribbon,
  index: number,
  heightAt: RoadHeight,
  from?: number,
): void {
  const sideX = -ribbon.hz(index) * HALF_TRACK_M;
  const sideZ = ribbon.hx(index) * HALF_TRACK_M;
  const x = ribbon.x(index);
  const z = ribbon.z(index);
  const right = heightAt(x + sideX, z + sideZ, from);
  const left = heightAt(x - sideX, z - sideZ, from);
  ribbon.setHeight(index, (left + right) / 2, (right - left) / (2 * HALF_TRACK_M));
}

/** Reads a new ribbon from its far end back: only that end can take a deck overhead for its road. */
export function probeWhole(ribbon: Ribbon, heightAt: RoadHeight): void {
  let from: number | undefined;
  for (let k = ribbon.end - 1; k >= ribbon.first; k--) {
    probeRibbon(ribbon, k, heightAt, from);
    from = ribbon.y(k);
  }
}

/** Writes the pose at `car.travel`; the wheels follow the ribbon, the body follows the wheels. */
export function poseOnRibbon(car: TrafficCar): void {
  const axle = car.length * AXLE_SHARE;
  car.ribbon.sample(car.travel, centre);
  car.ribbon.sample(car.travel + axle, front);
  car.ribbon.sample(car.travel - axle, rear);
  car.x = centre.x - centre.hz * car.shift;
  car.z = centre.z + centre.hx * car.shift;
  const dx = front.x - rear.x;
  const dz = front.z - rear.z;
  const base = Math.hypot(dx, dz);
  const known = base > 1e-6;
  const hx = known ? dx / base : centre.hx;
  const hz = known ? dz / base : centre.hz;
  car.yaw = Math.atan2(-hx, -hz) - Math.atan(car.shiftSlope);
  car.y = (front.y + rear.y) / 2;
  const slope = known ? Math.atan((rear.y - front.y) / base) : 0;
  car.pitch = clamp(slope + car.dive, MAX_TILT_RAD);
  car.roll = clamp(Math.atan((front.bank + rear.bank) / 2) + car.lean, MAX_TILT_RAD);
  // The front wheels point along the road they stand on; + is left.
  car.wheelSteer = clamp(Math.asin(clamp(hz * front.hx - hx * front.hz, 1)), MAX_STEER_RAD);
}

/** Moves the car towards the side `car.shiftWanted` metres off its lane while it drives. */
export function steerAside(car: TrafficCar, moved: number): void {
  if (moved === 0 || (car.shift === 0 && car.shiftWanted === 0)) return;
  const steepest = car.currentSpeed < CRAWL_MPS ? CRAWL_SHIFT_SLOPE : SHIFT_SLOPE;
  const slope = clamp((car.shiftWanted - car.shift) / SHIFT_EASE_M, steepest);
  car.shiftSlope += (slope - car.shiftSlope) * Math.min(1, (2 * moved) / SHIFT_EASE_M);
  car.shift = Math.max(0, car.shift + car.shiftSlope * moved);
  if (car.shiftWanted > 0 || car.shift > 0.01) return;
  car.shift = 0;
  car.shiftSlope = 0;
}

/** Rolls the wheels and moves the body on its springs. */
export function moveBody(car: TrafficCar, moved: number, acceleration: number, dt: number): void {
  car.wheelSpin = (car.wheelSpin + moved / WHEEL_RADIUS_M) % (2 * Math.PI);
  const ease = Math.min(1, SPRING_RATE * dt);
  const dive = clamp(-acceleration * DIVE_RAD_PER_MPS2, MAX_SPRING_RAD);
  // Steering left (+) presses the body to the right: the left side rises.
  const bend = Math.tan(car.wheelSteer) / (2 * AXLE_SHARE * car.length);
  const lean = clamp(
    -bend * car.currentSpeed * car.currentSpeed * LEAN_RAD_PER_MPS2,
    MAX_SPRING_RAD,
  );
  car.dive += (dive - car.dive) * ease;
  car.lean += (lean - car.lean) * ease;
}

/** True once a second: time to read the surface under the car again. */
function due(car: TrafficCar, dt: number): boolean {
  car.settle -= dt;
  if (car.settle > 0) return false;
  car.settle += SETTLE_S;
  if (car.settle <= 0) car.settle = SETTLE_S;
  return true;
}

export function settleOnRibbon(car: TrafficCar, dt: number, heightAt: RoadHeight): void {
  if (!due(car, dt)) return;
  const { ribbon, travel } = car;
  const axle = car.length * AXLE_SHARE + RIBBON_STEP_M;
  const first = Math.max(Math.floor((travel - axle) / RIBBON_STEP_M), ribbon.first);
  const last = Math.min(Math.ceil((travel + axle) / RIBBON_STEP_M), ribbon.end - 1);
  for (let k = first; k <= last; k++) probeRibbon(ribbon, k, heightAt, ribbon.y(k));
}

/** Puts a wreck on the ground where it slid to. */
export function settleWreck(
  car: TrafficCar,
  dt: number,
  sliding: boolean,
  heightAt: RoadHeight,
): void {
  if (!due(car, dt) && !sliding) return;
  const hx = -Math.sin(car.yaw);
  const hz = -Math.cos(car.yaw);
  const axle = car.length * AXLE_SHARE;
  const ahead = heightAt(car.x + hx * axle, car.z + hz * axle, car.y);
  const behind = heightAt(car.x - hx * axle, car.z - hz * axle, car.y);
  const right = heightAt(car.x - hz * HALF_TRACK_M, car.z + hx * HALF_TRACK_M, car.y);
  const left = heightAt(car.x + hz * HALF_TRACK_M, car.z - hx * HALF_TRACK_M, car.y);
  car.y = (ahead + behind) / 2;
  car.pitch = clamp(Math.atan((behind - ahead) / (2 * axle)), MAX_TILT_RAD);
  car.roll = clamp(Math.atan((right - left) / (2 * HALF_TRACK_M)), MAX_TILT_RAD);
}
