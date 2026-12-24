// A box that flies, tumbles, bounces off the ground and comes to rest. Toy physics: contacts only
// with the ground, at the eight corners. Pure numbers, no allocation per step.

const GRAVITY_MPS2 = 9.8;
const BOUNCE = 0.28;
/** Slower landings do not bounce, m/s. */
const BOUNCE_FROM_MPS = 1.2;
const FRICTION = 0.55;
const AIR_PER_S = 0.12;
const SPIN_AIR_PER_S = 0.5;
/** Extra braking of a body on the ground, 1/s, and of one that only trembles, below the speed. */
const GROUND_DRAG_PER_S = 1.6;
const CALM_DRAG_PER_S = 7;
const CALM_MPS = 0.8;
/** Share of the depth in the ground that is undone in one step. */
const LIFT_SHARE = 0.5;
const MAX_SPIN_RADPS = 14;
/** Below both for long enough the body sleeps, m/s, rad/s and s. */
const REST_MPS = 0.3;
const REST_RADPS = 0.7;
const SLEEP_AFTER_S = 0.4;
/** Whatever still trembles after this long sleeps too, s. */
const LONGEST_FALL_S = 9;
/** Thinnest half size the inertia is computed with, m: sheets would spin wildly. */
const MIN_HALF_M = 0.05;

export interface RigidBody {
  x: number;
  y: number;
  z: number;
  /** Rotation from body to world axes, row by row. */
  readonly r: Float64Array;
  vx: number;
  vy: number;
  vz: number;
  /** rad/s about the world axes */
  wx: number;
  wy: number;
  wz: number;
  /** Half sizes along the body axes, m. */
  readonly hx: number;
  readonly hy: number;
  readonly hz: number;
  readonly mass: number;
  age: number;
  /** Seconds of rest; asleep once `sleeping`. */
  still: number;
  sleeping: boolean;
  /** Speed of the hardest landing in the last step, m/s. */
  landed: number;
}

/** `ux, uz`: the world direction of the body's x axis. */
export function createRigidBody(
  at: { x: number; y: number; z: number },
  half: readonly [number, number, number],
  ux: number,
  uz: number,
  mass: number,
): RigidBody {
  return {
    ...at,
    r: Float64Array.of(ux, 0, -uz, 0, 1, 0, uz, 0, ux),
    vx: 0,
    vy: 0,
    vz: 0,
    wx: 0,
    wy: 0,
    wz: 0,
    hx: half[0],
    hy: half[1],
    hz: half[2],
    mass,
    age: 0,
    still: 0,
    sleeping: false,
    landed: 0,
  };
}

/** Inverse inertia of the turned box, symmetric: xx, xy, xz, yy, yz, zz. */
const inverse = new Float64Array(6);
function updateInverse({ r, hx, hy, hz, mass }: RigidBody): void {
  const x2 = Math.max(hx, MIN_HALF_M) ** 2;
  const y2 = Math.max(hy, MIN_HALF_M) ** 2;
  const z2 = Math.max(hz, MIN_HALF_M) ** 2;
  const a = 3 / (mass * (y2 + z2));
  const b = 3 / (mass * (x2 + z2));
  const c = 3 / (mass * (x2 + y2));
  let i = 0;
  for (let row = 0; row < 3; row++)
    for (let col = row; col < 3; col++)
      inverse[i++] =
        r[row * 3]! * r[col * 3]! * a +
        r[row * 3 + 1]! * r[col * 3 + 1]! * b +
        r[row * 3 + 2]! * r[col * 3 + 2]! * c;
}

/** Adds the impulse (px, py, pz) at the arm (ax, ay, az). */
function push(
  body: RigidBody,
  ax: number,
  ay: number,
  az: number,
  px: number,
  py: number,
  pz: number,
): void {
  body.vx += px / body.mass;
  body.vy += py / body.mass;
  body.vz += pz / body.mass;
  const tx = ay * pz - az * py;
  const ty = az * px - ax * pz;
  const tz = ax * py - ay * px;
  body.wx += inverse[0]! * tx + inverse[1]! * ty + inverse[2]! * tz;
  body.wy += inverse[1]! * tx + inverse[3]! * ty + inverse[4]! * tz;
  body.wz += inverse[2]! * tx + inverse[4]! * ty + inverse[5]! * tz;
}

/** How easily the point at the arm gives way along the unit direction (dx, dy, dz), 1/kg. */
function softness(
  mass: number,
  ax: number,
  ay: number,
  az: number,
  dx: number,
  dy: number,
  dz: number,
): number {
  const tx = ay * dz - az * dy;
  const ty = az * dx - ax * dz;
  const tz = ax * dy - ay * dx;
  return (
    1 / mass +
    tx * (inverse[0]! * tx + inverse[1]! * ty + inverse[2]! * tz) +
    ty * (inverse[1]! * tx + inverse[3]! * ty + inverse[4]! * tz) +
    tz * (inverse[2]! * tx + inverse[4]! * ty + inverse[5]! * tz)
  );
}

function turn(body: RigidBody, dt: number): void {
  const { r } = body;
  const spin = Math.hypot(body.wx, body.wy, body.wz);
  if (spin < 1e-6) return;
  const angle = Math.min(spin, MAX_SPIN_RADPS) * dt;
  const x = body.wx / spin;
  const y = body.wy / spin;
  const z = body.wz / spin;
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const k = 1 - c;
  for (let col = 0; col < 3; col++) {
    const a = r[col]!;
    const b = r[col + 3]!;
    const d = r[col + 6]!;
    const along = (x * a + y * b + z * d) * k;
    r[col] = a * c + (y * d - z * b) * s + x * along;
    r[col + 3] = b * c + (z * a - x * d) * s + y * along;
    r[col + 6] = d * c + (x * b - y * a) * s + z * along;
  }
  if (Math.random() < 0.05) straighten(r);
}

/** Rounding slowly skews a rotation: makes its columns unit and square again. */
function straighten(r: Float64Array): void {
  const unit = (col: number): void => {
    const length = Math.hypot(r[col]!, r[col + 3]!, r[col + 6]!);
    for (let i = col; i < 9; i += 3) r[i] = r[i]! / length;
  };
  unit(0);
  const dot = r[0]! * r[1]! + r[3]! * r[4]! + r[6]! * r[7]!;
  for (let i = 0; i < 9; i += 3) r[i + 1] = r[i + 1]! - dot * r[i]!;
  unit(1);
  r[2] = r[3]! * r[7]! - r[6]! * r[4]!;
  r[5] = r[6]! * r[1]! - r[0]! * r[7]!;
  r[8] = r[0]! * r[4]! - r[3]! * r[1]!;
}

export type GroundAt = (x: number, z: number) => number;

function touchGround(body: RigidBody, groundAt: GroundAt): boolean {
  const { r, hx, hy, hz } = body;
  let deepest = 0;
  for (let corner = 0; corner < 8; corner++) {
    const u = corner & 1 ? hx : -hx;
    const v = corner & 2 ? hy : -hy;
    const w = corner & 4 ? hz : -hz;
    const ax = r[0]! * u + r[1]! * v + r[2]! * w;
    const ay = r[3]! * u + r[4]! * v + r[5]! * w;
    const az = r[6]! * u + r[7]! * v + r[8]! * w;
    const depth = groundAt(body.x + ax, body.z + az) - (body.y + ay);
    if (depth < 0) continue;
    deepest = Math.max(deepest, depth);
    const down = body.vy + body.wz * ax - body.wx * az;
    if (down >= 0) continue;
    body.landed = Math.max(body.landed, -down);
    const back = -down > BOUNCE_FROM_MPS ? BOUNCE : 0;
    const lift = (-(1 + back) * down) / softness(body.mass, ax, ay, az, 0, 1, 0);
    push(body, ax, ay, az, 0, lift, 0);
    const sx = body.vx + body.wy * az - body.wz * ay;
    const sz = body.vz + body.wx * ay - body.wy * ax;
    const slip = Math.hypot(sx, sz);
    if (slip < 1e-6) continue;
    const dx = -sx / slip;
    const dz = -sz / slip;
    const stop = slip / softness(body.mass, ax, ay, az, dx, 0, dz);
    const rub = Math.min(stop, FRICTION * lift);
    push(body, ax, ay, az, dx * rub, 0, dz * rub);
  }
  body.y += deepest * LIFT_SHARE;
  return deepest > 0;
}

/** Advances a waking body; false once it sleeps. */
export function stepRigidBody(body: RigidBody, dt: number, groundAt: GroundAt): boolean {
  if (body.sleeping) return false;
  body.age += dt;
  body.landed = 0;
  const air = Math.exp(-AIR_PER_S * dt);
  const spinAir = Math.exp(-SPIN_AIR_PER_S * dt);
  body.vx *= air;
  body.vz *= air;
  body.vy = body.vy * air - GRAVITY_MPS2 * dt;
  body.wx *= spinAir;
  body.wy *= spinAir;
  body.wz *= spinAir;
  body.x += body.vx * dt;
  body.y += body.vy * dt;
  body.z += body.vz * dt;
  turn(body, dt);
  updateInverse(body);
  if (touchGround(body, groundAt)) {
    const speed = Math.hypot(body.vx, body.vy, body.vz);
    const spin = Math.hypot(body.wx, body.wy, body.wz);
    const calm = speed + spin < CALM_MPS;
    const drag = Math.exp(-(calm ? CALM_DRAG_PER_S : GROUND_DRAG_PER_S) * dt);
    body.vx *= drag;
    body.vz *= drag;
    body.wx *= drag;
    body.wy *= drag;
    body.wz *= drag;
    const slow = speed < REST_MPS && spin < REST_RADPS;
    body.still = slow ? body.still + dt : 0;
  } else body.still = 0;
  body.sleeping = body.still > SLEEP_AFTER_S || body.age > LONGEST_FALL_S;
  return !body.sleeping;
}

/** Throws the body: also one that slept. */
export function throwBody(body: RigidBody, vx: number, vy: number, vz: number): void {
  body.vx = vx;
  body.vy = vy;
  body.vz = vz;
  body.age = body.still = 0;
  body.sleeping = false;
}
