// Pure arcade flight of the parked helicopter: forward thrust, tail-rotor turn, climb/descend and
// terrain/building limits. No Babylon or DOM so unit tests can drive the exact production step.
import { BUTTON, type PlayerInput } from '../game/state';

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
  collisionRadiusM: 2.1,
  /** Above this altitude over the ground the hull may pass tall roofs. */
  collisionAltitudeM: 18,
} as const;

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
}

export interface HelicopterCollider {
  collideCircle(x: number, z: number, radius: number): { x: number; z: number; hit: boolean };
}

export interface HelicopterStepInput {
  forward: number;
  strafe: number;
  buttons: number;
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

export function isHelicopterLanded(state: HelicopterFlightState, groundY: number): boolean {
  return state.y - groundY <= 0.25 && state.vy <= 0.5 && Math.abs(state.speed) <= 1.5;
}

/** Advances one frame of flight, clamped to a sane step. */
export function stepHelicopterFlight(
  state: HelicopterFlightState,
  input: HelicopterStepInput,
  dt: number,
  groundAt: (x: number, z: number) => number,
  collider?: HelicopterCollider,
): void {
  const step = clamp(dt, 0, 0.1);
  if (!(step > 0)) return;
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

  const dtSafe = step;
  let nextX = state.x - Math.sin(state.yaw) * state.speed * dtSafe;
  let nextZ = state.z - Math.cos(state.yaw) * state.speed * dtSafe;

  const aheadGround = groundAt(nextX, nextZ);
  if (collider && state.y - aheadGround < cfg.collisionAltitudeM) {
    const pushed = collider.collideCircle(nextX, nextZ, cfg.collisionRadiusM);
    if (pushed.hit) {
      nextX = pushed.x;
      nextZ = pushed.z;
      state.speed *= 0.35;
    }
  }
  state.x = nextX;
  state.z = nextZ;

  const groundY = groundAt(state.x, state.z);
  const verticalTarget =
    climb > 0 && descend === 0 ? cfg.climbMps : descend > 0 && climb === 0 ? -cfg.descendMps : 0;
  state.vy = approach(state.vy, verticalTarget, cfg.verticalAccelMps2 * step);
  state.y += state.vy * step;
  if (state.y <= groundY) {
    state.y = groundY;
    state.vy = 0;
    state.grounded = true;
    return;
  }
  state.grounded = state.y - groundY < 0.04 && Math.abs(state.vy) < 0.05;
}
