// Arcade stunt scoring: what earns nitro charge, how chains grow, what breaks them.
// Pure numbers, no scene: `stunt-mode.ts` feeds it one observation per frame.

export const CHARGE_MAX = 100;
/** A full meter lasts this long: CHARGE_MAX / NITRO_DRAIN_PER_S seconds. */
export const NITRO_DRAIN_PER_S = 25;
/** A new press needs at least this much, so an empty meter does not stutter. */
export const NITRO_MIN_START = 5;

/** A drift: body this far off the travel, at least this fast and really sliding. */
export const DRIFT_MIN_ANGLE_RAD = 0.25;
export const DRIFT_MIN_MPS = 9;
export const DRIFT_MIN_SLIDE = 0.5;
export const DRIFT_MIN_S = 0.7;
/** A shorter straightening, as when the drift changes sides, does not end it, s. */
export const DRIFT_GRACE_S = 0.4;
const DRIFT_PER_S = 6;
const DRIFT_LONG_PER_S2 = 1.5;
const DRIFT_MAX = 35;

export const JUMP_MIN_AIR_S = 0.3;
/** Landing with the nose further than this from the travel is not clean. */
export const JUMP_CLEAN_ANGLE_RAD = 0.35;
const JUMP_BASE = 8;
const JUMP_PER_S = 20;
const JUMP_MAX = 30;

export const NEAR_MIN_MPS = 14;
export const NEAR_GAIN = 6;
/** Gap under which a near miss counts double-close, m. */
export const NEAR_CLOSE_M = 0.4;
export const NEAR_CLOSE_BONUS = 4;

/** The next trick within this time continues the chain, s. */
export const CHAIN_S = 4;
const CHAIN_STEP = 0.25;
const CHAIN_MAX_FACTOR = 2;

export type Trick = 'drift' | 'jump' | 'near';

export interface Award {
  trick: Trick;
  /** Charge added by it, whole number (the meter may already be full). */
  gain: number;
  /** 1 = a single trick, 2 = the second in a row, … */
  chain: number;
}

export interface Observation {
  speed: number;
  slipAngle: number;
  slide: number;
  airborne: boolean;
  /** Seconds in the air when the car touched down in this frame, else 0. */
  landedS: number;
  /** Gaps of the near misses finished in this frame, m. */
  nearGaps: readonly number[];
  /** The car hit something in this frame. */
  crashed: boolean;
  /** A person is ahead: nothing is earned near people. */
  people: boolean;
}

export interface StuntState {
  charge: number;
  chain: number;
  chainLeft: number;
  driftS: number;
  driftIdle: number;
}

export const createStuntState = (): StuntState => ({
  charge: 0,
  chain: 0,
  chainLeft: 0,
  driftS: 0,
  driftIdle: 0,
});

/** Throws away what is running; the charge already earned stays. */
export function breakCombo(s: StuntState): void {
  s.chain = s.chainLeft = s.driftS = s.driftIdle = 0;
}

export const driftGain = (seconds: number): number =>
  Math.min(DRIFT_MAX, DRIFT_PER_S * seconds + DRIFT_LONG_PER_S2 * seconds * seconds);
export const jumpGain = (airS: number): number => Math.min(JUMP_MAX, JUMP_BASE + JUMP_PER_S * airS);
export const nearGain = (gap: number): number =>
  NEAR_GAIN + (gap <= NEAR_CLOSE_M ? NEAR_CLOSE_BONUS : 0);
export const chainFactor = (chain: number): number =>
  Math.min(CHAIN_MAX_FACTOR, 1 + CHAIN_STEP * (chain - 1));

function award(s: StuntState, trick: Trick, base: number, out: Award[]): void {
  s.chain++;
  s.chainLeft = CHAIN_S;
  const gain = Math.round(base * chainFactor(s.chain));
  s.charge = Math.min(CHARGE_MAX, s.charge + gain);
  out.push({ trick, gain, chain: s.chain });
}

/** One frame of driving; returns the tricks that were finished in it. */
export function stepStunts(s: StuntState, o: Observation, dt: number): Award[] {
  const out: Award[] = [];
  if (o.crashed || o.people) {
    breakCombo(s);
    return out;
  }
  const drifting =
    !o.airborne &&
    o.slide >= DRIFT_MIN_SLIDE &&
    o.speed >= DRIFT_MIN_MPS &&
    Math.abs(o.slipAngle) >= DRIFT_MIN_ANGLE_RAD;
  if (drifting) {
    s.driftS += dt;
    s.driftIdle = 0;
  } else if (s.driftS > 0) {
    s.driftIdle += dt;
    if (s.driftIdle > DRIFT_GRACE_S) {
      if (s.driftS >= DRIFT_MIN_S) award(s, 'drift', driftGain(s.driftS), out);
      s.driftS = s.driftIdle = 0;
    }
  }
  if (o.landedS >= JUMP_MIN_AIR_S) {
    if (Math.abs(o.slipAngle) <= JUMP_CLEAN_ANGLE_RAD) award(s, 'jump', jumpGain(o.landedS), out);
    else breakCombo(s);
  }
  for (const gap of o.nearGaps) if (o.speed >= NEAR_MIN_MPS) award(s, 'near', nearGain(gap), out);
  // A running drift or a flight holds the chain open.
  if (s.driftS === 0 && !o.airborne && s.chain > 0) {
    s.chainLeft -= dt;
    if (s.chainLeft <= 0) s.chain = 0;
  }
  return out;
}

/** Spends charge while the key is held; true while the nitro burns. */
export function stepNitro(s: StuntState, held: boolean, burning: boolean, dt: number): boolean {
  if (!held || s.charge <= 0 || (!burning && s.charge < NITRO_MIN_START)) return false;
  s.charge = Math.max(0, s.charge - NITRO_DRAIN_PER_S * dt);
  return true;
}
