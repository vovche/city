// Getting stuck and getting out: a passenger car bogs down in a field and hangs in a wet pothole;
// rocking it forwards and back frees it. Pure.
import type { SurfaceKind } from './surface-kind';

export type StuckIn = 'field' | 'pothole';

export interface Bog {
  /** 0 rolls free … 1 the wheels are dug in. */
  sink: number;
  stuck: StuckIn | null;
  /** Good swings so far. */
  swings: number;
  direction: number;
  /** s since the gas changed direction */
  since: number;
  /** s in which nothing holds the car again */
  grace: number;
  inHole: boolean;
}

export interface BogInput {
  kind: SurfaceKind;
  wet: number;
  offroad: boolean;
  hole: boolean;
  /** m/s along the ground */
  speed: number;
  /** −1…1 */
  throttle: number;
}

export type BogEvent = 'stuck' | 'swing' | 'freed' | 'jolt' | null;

export const SWINGS_NEEDED: Readonly<Record<StuckIn, number>> = { pothole: 3, field: 5 };
/** A swing counts when the gas turns round within this time, s. */
const SWING_MIN_S = 0.2;
const SWING_MAX_S = 1.5;
/** Chance that a good swing moves the car on. */
const SWING_CHANCE = 0.75;
/** Seconds of driving in a field until the car is stuck. */
const SINK_DRY_S = 3;
const SINK_WET_S = 1.8;
const UNSINK_PER_S = 0.6;
const GRACE_S = 8;
/** A faster car jumps the hole, m/s. */
export const HOLE_PASS_MPS = 9;
const WET_ENOUGH = 0.5;
const GAS = 0.4;

export const createBog = (): Bog => ({
  sink: 0,
  stuck: null,
  swings: 0,
  direction: 0,
  since: 0,
  grace: 0,
  inHole: false,
});

export function stepBog(
  bog: Bog,
  input: BogInput,
  dt: number,
  random: () => number = Math.random,
): BogEvent {
  if (bog.stuck) return rock(bog, input.throttle, dt, random);
  bog.grace = Math.max(0, bog.grace - dt);
  const soft = input.kind === 'field' || input.kind === 'mud';
  const entered = input.hole && !bog.inHole;
  bog.inHole = input.hole;
  if (input.offroad || bog.grace > 0) {
    bog.sink = 0;
    return entered ? 'jolt' : null;
  }
  const driving = Math.abs(input.throttle) >= GAS || input.speed > 1;
  if (soft && driving) bog.sink += dt / (input.wet > WET_ENOUGH ? SINK_WET_S : SINK_DRY_S);
  else if (!soft) bog.sink = Math.max(0, bog.sink - UNSINK_PER_S * dt);
  if (bog.sink >= 1) return hold(bog, 'field');
  if (!entered) return null;
  return input.wet > WET_ENOUGH && input.speed < HOLE_PASS_MPS ? hold(bog, 'pothole') : 'jolt';
}

function hold(bog: Bog, where: StuckIn): BogEvent {
  bog.stuck = where;
  bog.sink = 1;
  bog.swings = bog.direction = bog.since = 0;
  return 'stuck';
}

function rock(bog: Bog, throttle: number, dt: number, random: () => number): BogEvent {
  bog.since += dt;
  const direction = Math.abs(throttle) < GAS ? 0 : Math.sign(throttle);
  if (direction === 0 || direction === bog.direction) return null;
  const inTime = bog.direction !== 0 && bog.since >= SWING_MIN_S && bog.since <= SWING_MAX_S;
  if (bog.since > SWING_MAX_S) bog.swings = 0;
  bog.direction = direction;
  bog.since = 0;
  if (!inTime || random() >= SWING_CHANCE) return null;
  if (++bog.swings < SWINGS_NEEDED[bog.stuck!]) return 'swing';
  Object.assign(bog, createBog(), { grace: GRACE_S, inHole: true });
  return 'freed';
}
