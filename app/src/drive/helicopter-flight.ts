// Pure arcade flight of the parked helicopter: forward thrust, tail-rotor turn, climb/descend,
// landing on whatever is under the skids and the rule of what counts as a crash. No Babylon or DOM
// so unit tests can drive the exact production step.
import { BUTTON, type PlayerInput } from '../game/state';
import type { HelicopterWorld, SurfaceKind } from './helicopter-obstacles';

/** Speeds and response of the small sightseeing helicopter. */
export const HELICOPTER_FLIGHT = {
  maxForwardMps: 42,
  maxReverseMps: 10,
  accelMps2: 14,
  coastMps2: 6,
  yawRateRadS: 1.25,
  climbMps: 9,
  descendMps: 11,
  verticalAccelMps2: 16,
  collisionRadiusM: 2.2,
  /** Slower than `flareBelowMps` forward, a descent is eased off near the floor. */
  flareBelowMps: 12,
  flareHeightM: 8,
  flareMinMps: 2.5,
  flarePerS: 0.8,
} as const;

/** What is a hard hit: anything gentler only stops the helicopter. */
export const HELICOPTER_CRASH = {
  wallMps: 8,
  treeMps: 7,
  sinkMps: 8,
  skidMps: 20,
  /** Below this sink a fast touch of the floor is a brush, not a landing. */
  skidSinkMps: 0.8,
} as const;

/** Longest step of the horizontal movement, m, so that nothing thin is jumped over. */
const SUBSTEP_M = 0.8;
const BUMP_KEEPS = 0.35;

export interface HelicopterFlightState {
  x: number;
  /** Ground contact of the skids, m. */
  y: number;
  z: number;
  yaw: number;
  /** Signed speed along the nose, m/s. */
  speed: number;
  vy: number;
  grounded: boolean;
  /** What the skids stand on, or last flew over. */
  on: SurfaceKind;
}

export interface HelicopterStepInput {
  forward: number;
  strafe: number;
  buttons: number;
}

export interface HelicopterHit {
  kind: 'wall' | 'tree' | 'hard';
  /** Closing speed, m/s. */
  speed: number;
}

const clamp = (value: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, value));

const approach = (value: number, target: number, maxDelta: number): number =>
  value + clamp(target - value, -maxDelta, maxDelta);

export const helicopterInput = (
  input: Pick<PlayerInput, 'forward' | 'strafe' | 'buttons'>,
): HelicopterStepInput => ({
  forward: input.forward,
  strafe: input.strafe,
  buttons: input.buttons,
});

export function isHelicopterLanded(state: HelicopterFlightState, floorY: number): boolean {
  return state.y - floorY <= 0.25 && state.vy <= 0.5 && Math.abs(state.speed) <= 1.5;
}

/** Moves along the nose; returns the hard hit that ended the movement, if any. */
function moveHorizontally(
  state: HelicopterFlightState,
  dt: number,
  world: HelicopterWorld,
): HelicopterHit | null {
  const travel = state.speed * dt;
  const steps = Math.max(1, Math.ceil(Math.abs(travel) / SUBSTEP_M));
  const dirX = -Math.sin(state.yaw);
  const dirZ = -Math.cos(state.yaw);
  for (let i = 0; i < steps; i++) {
    const wantX = state.x + (dirX * travel) / steps;
    const wantZ = state.z + (dirZ * travel) / steps;
    const pushed = world.push(wantX, wantZ, HELICOPTER_FLIGHT.collisionRadiusM, state.y);
    state.x = pushed.x;
    state.z = pushed.z;
    if (!pushed.hit) continue;
    const nx = pushed.x - wantX;
    const nz = pushed.z - wantZ;
    const length = Math.hypot(nx, nz);
    const closing =
      length > 1e-6 ? Math.max(0, -((dirX * nx + dirZ * nz) / length) * state.speed) : 0;
    const limit = pushed.hit === 'tree' ? HELICOPTER_CRASH.treeMps : HELICOPTER_CRASH.wallMps;
    state.speed *= BUMP_KEEPS;
    return closing >= limit ? { kind: pushed.hit, speed: closing } : null;
  }
  return null;
}

/** Advances one frame of flight, clamped to a sane step; returns the crash it ran into. */
export function stepHelicopterFlight(
  state: HelicopterFlightState,
  input: HelicopterStepInput,
  dt: number,
  world: HelicopterWorld,
): HelicopterHit | null {
  const step = clamp(dt, 0, 0.1);
  if (!(step > 0)) return null;
  const cfg = HELICOPTER_FLIGHT;
  const forward = clamp(input.forward, -1, 1);
  const turn = clamp(input.strafe, -1, 1);
  const climb = (input.buttons & BUTTON.HANDBRAKE) !== 0 ? 1 : 0;
  const descend = (input.buttons & BUTTON.SPRINT) !== 0 ? 1 : 0;

  // Positive yaw turns left in the game's convention (yaw 0 looks to -z); D turns right.
  state.yaw -= turn * cfg.yawRateRadS * step;

  const targetSpeed = forward >= 0 ? forward * cfg.maxForwardMps : forward * cfg.maxReverseMps;
  const speedRate = forward !== 0 ? cfg.accelMps2 : cfg.coastMps2;
  state.speed = approach(state.speed, targetSpeed, speedRate * step);

  const hit = moveHorizontally(state, step, world);
  if (hit) return hit;

  const floor = world.floorAt(state.x, state.z, state.yaw, state.y);
  let verticalTarget =
    climb > 0 && descend === 0 ? cfg.climbMps : descend > 0 && climb === 0 ? -cfg.descendMps : 0;
  const above = state.y - floor.height;
  if (Math.abs(state.speed) < cfg.flareBelowMps && above < cfg.flareHeightM)
    verticalTarget = Math.max(verticalTarget, -Math.max(cfg.flareMinMps, above * cfg.flarePerS));
  state.vy = approach(state.vy, verticalTarget, cfg.verticalAccelMps2 * step);
  const airborne = !state.grounded;
  state.y += state.vy * step;
  state.on = floor.kind;
  if (state.y <= floor.height) {
    const sink = -state.vy;
    state.y = floor.height;
    state.vy = 0;
    state.grounded = true;
    const skid = Math.abs(state.speed);
    const hard =
      sink >= HELICOPTER_CRASH.sinkMps ||
      (skid >= HELICOPTER_CRASH.skidMps && sink >= HELICOPTER_CRASH.skidSinkMps);
    return airborne && hard ? { kind: 'hard', speed: Math.max(sink, skid / 2) } : null;
  }
  state.grounded = state.y - floor.height < 0.04 && Math.abs(state.vy) < 0.05;
  return null;
}
