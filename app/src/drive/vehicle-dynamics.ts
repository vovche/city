// How the car moves: engine, brakes, steering, sideways grip and drift. Pure numbers, no scene.
// The velocity lives in the car's own axes (`speed` along the nose, `slip` to the right), so the
// body can point away from where it travels. Every rate is integrated in closed form or slewed
// linearly: 30 and 144 frames per second give the same drive.
import type { Handling } from './handling';
import type { RealCar } from './realistic';
import type { Traction } from './traction';

export interface VehicleInput {
  /** −1…1: gas, or brake and reverse */
  throttle: number;
  /** −1…1, + = right */
  steer: number;
  /** Shift: nitro */
  boost: boolean;
  /** Space: breaks the rear tyres loose while turning */
  handbrake: boolean;
  /** Arcade nitro burns; absent while the arcade option is off. */
  nitro?: boolean;
  /** What the ground allows; absent on dry asphalt. */
  traction?: Traction;
  /** What the model of the car can do; absent = the plain car. */
  handling?: Handling;
  /** Realistic physics: the figures of the car; absent = the forgiving arcade car. */
  real?: RealCar;
}

export interface VehicleState {
  /** 0 looks to −z, grows to the left, radians */
  yaw: number;
  /** along the nose, m/s; negative in reverse */
  speed: number;
  /** sideways, m/s; + = to the right of the nose */
  slip: number;
  /** rad/s, + = to the left */
  yawRate: number;
  /** wheel position after smoothing, −1…1 */
  steer: number;
  /** 0 = the tyres hold, 1 = full drift */
  slide: number;
  /** seconds the last wall contact still counts */
  pressed: number;
}

/** City speeds: 120 km/h cruising, 250 km/h with Shift. */
export const MAX_FORWARD_MPS = 120 / 3.6;
export const MAX_BOOST_MPS = 250 / 3.6;
export const MAX_REVERSE_MPS = 7;
const ACCEL_MPS2 = 14;
const BOOST_ACCEL_MPS2 = 20;
/** Arcade nitro: 310 km/h and a harder pull. */
export const MAX_NITRO_MPS = 310 / 3.6;
export const NITRO_ACCEL_MPS2 = 34;
/** The strongest pull forwards without it. */
export const MAX_ACCEL_MPS2 = BOOST_ACCEL_MPS2;
const BRAKE_MPS2 = 18;
const REVERSE_ACCEL_MPS2 = 5;
const MAX_SOFT_SLOWING_MPS2 = 9;
/** Below this forward speed the brake becomes reverse gear, m/s. */
const REVERSE_BELOW_MPS = 0.2;
/** Coasting loss, 1/s. */
const DRAG_PER_S = 0.7;
/** Realistic coasting: air drag per (m/s)², 1/m. */
const AIR_PER_M = 0.0005;
/** Realistic ground below this share of the dry brake counts as slippery. */
const SLICK_BELOW = 0.6;
/** Realistic keys turn the wheel slower the faster the car goes: half as fast at this speed. */
const STEER_HALF_MPS = 30;
/** A front-driven car pulls itself out of a drift this much sooner. */
const FWD_SLIDE_OUT = 1.6;

/** Full lock moves this much per second: a key press eases in, a release centres faster. */
const STEER_IN_PER_S = 6;
const STEER_BACK_PER_S = 9;
/** Turn rate at full lock in town, rad/s; reached at `TURN_FULL_MPS`, below it the radius is fixed. */
const TURN_RATE = 1.35;
const TURN_FULL_MPS = 7;
/** Sideways acceleration the tyres hold: above ~58 km/h the same key turns the car less, m/s². */
const TURN_GRIP_MPS2 = 22;
const YAW_FOLLOW_PER_S = 10;
/** How fast holding tyres kill sideways motion, 1/s. */
const GRIP_PER_S = 14;

/** A drift starts and lives only above these speeds, m/s. */
const SLIDE_START_MPS = 6;
const SLIDE_KEEP_MPS = 4;
/** Steering needed to break the tyres loose and to keep a powered drift going. */
const SLIDE_START_STEER = 0.15;
const SLIDE_KEEP_STEER = 0.25;
/** Body angle under which a released drift is over, rad. */
const SLIDE_KEEP_ANGLE_RAD = 0.1;
const SLIDE_IN_PER_S = 5;
const SLIDE_OUT_PER_S = 2.2;
const SLIDE_LOST_PER_S = 6;
/** Turn rate a drifting car gets from full lock, rad/s. */
const SLIDE_TURN_RATE = 2.4;
/**
 * The nose returns towards the travel by this share of the body angle per second. It grows with
 * the angle, so full lock settles near 45° and the car can never spin out.
 */
const SLIDE_ALIGN_PER_S = 1.7;
const SLIDE_GRIP_PER_S = 1.5;
/** Extra sideways grip under the foot brake, 1/s. */
const SLIDE_BRAKE_GRIP_PER_S = 2;
/** Above this speed a drift gets proportionally wider, down to `SLIDE_WIDEST` of the turn rate. */
const SLIDE_FULL_MPS = 20;
const SLIDE_WIDEST = 0.45;
/** Share of the sideways energy the tyres give back forwards: a drift exits with speed. */
const SLIDE_RETURN = 0.55;
const HANDBRAKE_MPS2 = 7;
/** Engine share that still reaches the road with the handbrake pulled. */
const HANDBRAKE_ENGINE = 0.35;

/** Speed kept away from a wall on contact, share of the speed into it. */
const WALL_BOUNCE = 0.12;
/** With gas a car pressed to a wall steers as if it rolled this fast: the nose comes free, m/s. */
const PRESSED_TURN_MPS = 1.8;
const PRESSED_FOR_S = 0.1;
/** Speed lost while scraping along a wall, 1/s. */
const WALL_SCRAPE_PER_S = 1.2;

const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), hi);
const approach = (from: number, to: number, step: number): number =>
  from < to ? Math.min(to, from + step) : Math.max(to, from - step);

export const createVehicleState = (yaw = 0): VehicleState => ({
  yaw,
  speed: 0,
  slip: 0,
  yawRate: 0,
  steer: 0,
  slide: 0,
  pressed: 0,
});

/** Stands still where it is: placed, blocked or knocked out. */
export function stopVehicle(s: VehicleState): void {
  s.speed = s.slip = s.yawRate = s.steer = s.slide = s.pressed = 0;
}

/** Real travel speed whatever way the nose points, m/s. */
export const travelSpeed = (s: VehicleState): number => Math.hypot(s.speed, s.slip);

/** Angle from the nose to the travel, rad; + = travels to the right of the nose. 0 in reverse. */
export const slipAngle = (s: VehicleState): number =>
  s.speed > 0 ? Math.atan2(s.slip, s.speed) : 0;

/** Scales the whole velocity, keeping its direction. */
export function scaleVelocity(s: VehicleState, factor: number): void {
  s.speed *= factor;
  s.slip *= factor;
}

function stepEngine(s: VehicleState, input: VehicleInput, dt: number): void {
  const { boost, handbrake, nitro, traction, real } = input;
  let brake = BRAKE_MPS2 * (traction?.brake ?? 1);
  if (real) {
    const share = traction?.brake ?? 1;
    brake = real.brake * share * (share < SLICK_BELOW ? real.slick : 1);
  }
  // Nitro pushes without the gas key; the brake still wins.
  const throttle = nitro && input.throttle >= 0 ? 1 : input.throttle;
  const own = real
    ? real.top
    : (boost ? MAX_BOOST_MPS : MAX_FORWARD_MPS) * (input.handling?.top ?? 1);
  const top = (nitro ? MAX_NITRO_MPS * (input.handling?.top ?? 1) : own) * (traction?.top ?? 1);
  if (throttle > 0) {
    // Must cross zero: stopping exactly there lets the last sideways motion hold the car back.
    if (s.speed < 0) s.speed += brake * dt;
    else {
      // Past the top speed (nitro released) the same formula slows the car down smoothly.
      const engine = handbrake ? HANDBRAKE_ENGINE : 1;
      let pull = nitro ? NITRO_ACCEL_MPS2 : boost ? BOOST_ACCEL_MPS2 : ACCEL_MPS2;
      let share = input.handling?.accel ?? 1;
      if (real && !nitro) {
        pull = real.pull;
        share = 1;
      }
      let accel = throttle * pull * engine * (traction?.accel ?? 1) * share;
      // Wheelspin: the driven wheels put down no more than the ground holds.
      if (real && !nitro) accel = Math.min(accel, real.wheels * (traction?.grip ?? 1));
      // Soft ground slows a fast car firmly, not like a wall.
      s.speed += Math.max(accel * (1 - s.speed / top), -MAX_SOFT_SLOWING_MPS2) * dt;
    }
  } else if (throttle < 0) {
    if (s.speed > REVERSE_BELOW_MPS) s.speed = Math.max(0, s.speed + throttle * brake * dt);
    else if (!handbrake) s.speed = s.speed - REVERSE_ACCEL_MPS2 * dt;
  } else if (real) s.speed = approach(s.speed, 0, (real.coast + AIR_PER_M * s.speed ** 2) * dt);
  else s.speed *= Math.exp(-DRAG_PER_S * dt);
  if (traction) s.speed *= Math.exp(-traction.drag * dt);
  if (handbrake) s.speed = approach(s.speed, 0, HANDBRAKE_MPS2 * dt);
  // Above the everyday limit only nitro gets a car, and it may coast down from there.
  const most = nitro === undefined ? MAX_BOOST_MPS : MAX_NITRO_MPS;
  s.speed = clamp(s.speed, -MAX_REVERSE_MPS, most);
}

function stepSlide(s: VehicleState, input: VehicleInput, dt: number): void {
  const travel = travelSpeed(s);
  if (s.speed <= 0 || travel < SLIDE_KEEP_MPS) {
    s.slide = approach(s.slide, 0, SLIDE_LOST_PER_S * dt);
    return;
  }
  const angle = slipAngle(s);
  const sliding = Math.abs(angle) > SLIDE_KEEP_ANGLE_RAD;
  if (input.handbrake && travel > SLIDE_START_MPS) {
    if (sliding || Math.abs(s.steer) > SLIDE_START_STEER)
      s.slide = approach(s.slide, 1, SLIDE_IN_PER_S * dt);
    return;
  }
  // Gas and steering into the turn hold the drift without the handbrake; anything else ends it.
  const intoTurn = -s.steer * Math.sign(angle) > SLIDE_KEEP_STEER;
  if (sliding && intoTurn && input.throttle > 0) return;
  const out = input.real?.drive === 'fwd' ? FWD_SLIDE_OUT : 1;
  s.slide = approach(s.slide, 0, SLIDE_OUT_PER_S * out * dt);
}

/** One step: changes the velocity and the heading; the caller moves the car and collides it. */
export function stepVehicle(s: VehicleState, input: VehicleInput, dt: number): void {
  stepEngine(s, input, dt);
  const centring = input.steer * s.steer <= 0 && s.steer !== 0;
  const { real } = input;
  const inRate = real ? STEER_IN_PER_S / (1 + Math.abs(s.speed) / STEER_HALF_MPS) : STEER_IN_PER_S;
  s.steer = approach(s.steer, input.steer, (centring ? STEER_BACK_PER_S : inRate) * dt);
  stepSlide(s, input, dt);

  let holds = input.traction?.grip ?? 1;
  if (real && holds < SLICK_BELOW) holds *= real.slick;
  const pressed = s.pressed > 0 && input.throttle > 0 && !input.handbrake;
  s.pressed = Math.max(0, s.pressed - dt);
  const along = Math.max(Math.abs(s.speed), pressed ? PRESSED_TURN_MPS : 0);
  const forwards = pressed ? 1 : Math.sign(s.speed);
  const steered = real
    ? along / real.radius
    : TURN_RATE * (input.handling?.turn ?? 1) * Math.min(1, along / TURN_FULL_MPS);
  const held = Math.min(steered, ((real ? real.lateral : TURN_GRIP_MPS2) * holds) / along);
  const holdRate = along > 0 ? -s.steer * forwards * held : 0;
  const wide = clamp(SLIDE_FULL_MPS / Math.max(travelSpeed(s), 1), SLIDE_WIDEST, 1);
  const slideRate = -(s.steer * SLIDE_TURN_RATE + slipAngle(s) * SLIDE_ALIGN_PER_S) * wide;
  const wanted = holdRate + (slideRate - holdRate) * s.slide;
  s.yawRate += (wanted - s.yawRate) * (1 - Math.exp(-YAW_FOLLOW_PER_S * dt));

  // The body turns, the momentum does not: part of the speed becomes sideways motion.
  const turn = s.yawRate * dt;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const speed = s.speed * cos - s.slip * sin;
  const slip = s.slip * cos + s.speed * sin;
  s.yaw += turn;

  const slideGrip = SLIDE_GRIP_PER_S * wide + (input.throttle < 0 ? SLIDE_BRAKE_GRIP_PER_S : 0);
  const grip = (GRIP_PER_S + (slideGrip - GRIP_PER_S) * s.slide) * holds;
  s.slip = slip * Math.exp(-grip * dt);
  const returned = 1 + (SLIDE_RETURN - 1) * s.slide;
  const energy = speed * speed + (slip * slip - s.slip * s.slip) * returned;
  s.speed = Math.sign(speed) * Math.sqrt(energy);
}

/** World velocity of the car, m/s. */
export function worldVelocity(s: VehicleState, out: { x: number; z: number }): void {
  const sin = Math.sin(s.yaw);
  const cos = Math.cos(s.yaw);
  out.x = -sin * s.speed + cos * s.slip;
  out.z = -cos * s.speed - sin * s.slip;
}

/**
 * Contact with a wall whose outward normal is (nx, nz): the speed into it is lost with a small
 * bounce, the rest slides along.
 */
export function hitWall(s: VehicleState, nx: number, nz: number, dt: number): void {
  const sin = Math.sin(s.yaw);
  const cos = Math.cos(s.yaw);
  let vx = -sin * s.speed + cos * s.slip;
  let vz = -cos * s.speed - sin * s.slip;
  const into = vx * nx + vz * nz;
  if (into >= 0) return;
  s.pressed = PRESSED_FOR_S;
  vx -= nx * into * (1 + WALL_BOUNCE);
  vz -= nz * into * (1 + WALL_BOUNCE);
  const kept = Math.exp(-WALL_SCRAPE_PER_S * dt);
  s.speed = (-sin * vx - cos * vz) * kept;
  s.slip = (cos * vx - sin * vz) * kept;
}
