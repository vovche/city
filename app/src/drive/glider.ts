// The hang glider: the run off a roof, the glide and the way it ends. Pure, so unit tests fly it.

export const GLIDER = {
  /** Speeds through the air, m/s: flared, hands off, diving. */
  slow: 8.5,
  trim: 11.5,
  fast: 22,
  /** Sink at the best speed, m/s, and how fast it grows away from it. */
  bestSink: 1,
  sinkGrowth: 0.013,
  bestSpeed: 11,
  maxBankRad: 0.65,
  bankPerS: 1.4,
  speedPerS: 0.9,
  runMps: 7,
  runGain: 6,
  /** A landing no faster than this, forwards and down, hurts nobody, m/s. */
  softSpeed: 13,
  softSink: 3,
} as const;
const G = 9.81;
/** A roof or the ground this far under the feet is air to fly in, m. */
const EDGE_M = 0.8;
/** A hill that falls away steeper than this under a full run lets the glider go; the run for it, m/s. */
const STEEP = 0.45;
const STEEP_RUN_MPS = 6;

export interface GliderState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  bank: number;
  /** Up is positive, m/s. */
  climb: number;
  flying: boolean;
  /** Forward is still held from the run, so it does not dive yet. */
  runHeld: boolean;
}

export interface GliderAir {
  /** Ground or roof under a point that is not above `limit`. */
  floorAt(x: number, z: number, limit: number): number;
  liftAt(x: number, y: number, z: number): number;
  /** A wall or a tree in the way at this height, and where one ends up in front of it. */
  hit(x: number, z: number, y: number): { x: number; z: number } | null;
  /** A steep hillside is a place to start from too, not only the edge of a roof. */
  hills?: boolean;
}

export interface GliderInput {
  /** Forward: run, then dive; back: slow down and flare. */
  forward: number;
  /** Positive turns right. */
  strafe: number;
}

export type GliderEnd = { kind: 'landed'; drop: number } | { kind: 'crash'; drop: number } | null;

export function gliderOn(x: number, y: number, z: number, yaw: number): GliderState {
  return { x, y, z, yaw, speed: 0, bank: 0, climb: 0, flying: false, runHeld: false };
}

/** Sink in still air, m/s. */
export function sinkAt(speed: number, bank: number): number {
  const polar = GLIDER.bestSink + GLIDER.sinkGrowth * (speed - GLIDER.bestSpeed) ** 2;
  return polar / Math.cos(bank);
}

/** How high a fall hurts as much as this landing does, m. */
export function landingDrop(speed: number, sink: number): number {
  return Math.max(0, speed - GLIDER.softSpeed) * 0.5 + Math.max(0, sink - GLIDER.softSink);
}

const approach = (value: number, target: number, step: number): number =>
  value + Math.max(-step, Math.min(step, target - value));

/** Advances the glider; returns how the flight ended, null while it goes on. */
export function stepGlider(
  s: GliderState,
  input: GliderInput,
  air: GliderAir,
  dt: number,
): GliderEnd {
  if (input.forward <= 0) s.runHeld = false;
  const forward = s.runHeld ? 0 : Math.max(-1, Math.min(1, input.forward));
  const turn = Math.max(-1, Math.min(1, input.strafe));
  if (!s.flying) {
    s.speed = approach(s.speed, forward > 0 ? GLIDER.runMps : 0, GLIDER.runGain * dt);
    s.yaw -= turn * 1.8 * dt;
    s.bank = 0;
  } else {
    s.bank = approach(s.bank, turn * GLIDER.maxBankRad, GLIDER.bankPerS * dt);
    s.yaw -= ((G * Math.tan(s.bank)) / Math.max(s.speed, GLIDER.slow)) * dt;
  }
  const x = s.x - Math.sin(s.yaw) * s.speed * dt;
  const z = s.z - Math.cos(s.yaw) * s.speed * dt;
  const wall = air.hit(x, z, s.y);
  if (wall) {
    s.x = wall.x;
    s.z = wall.z;
    if (!s.flying) {
      s.speed = 0;
      return null;
    }
    return { kind: 'crash', drop: s.speed * 0.3 };
  }
  s.x = x;
  s.z = z;
  const floor = air.floorAt(x, z, s.y + 0.4);
  if (!s.flying) {
    const steep =
      air.hills && s.speed > STEEP_RUN_MPS && forward > 0 && s.y - floor > STEEP * s.speed * dt;
    if (!steep && s.y - floor <= EDGE_M) {
      s.y = floor;
      s.climb = 0;
      return null;
    }
    s.flying = true;
    s.runHeld = forward > 0;
    s.speed = Math.max(s.speed, GLIDER.slow);
  }
  const target =
    forward >= 0
      ? GLIDER.trim + (GLIDER.fast - GLIDER.trim) * forward
      : GLIDER.trim + (GLIDER.trim - GLIDER.slow) * forward;
  const before = s.speed;
  s.speed = approach(s.speed, target, GLIDER.speedPerS * Math.abs(target - s.speed) * dt + dt);
  // Speed is bought with height and pays it back.
  const exchange = (s.speed * s.speed - before * before) / (2 * G);
  s.climb = air.liftAt(s.x, s.y, s.z) - sinkAt(s.speed, s.bank) - exchange / Math.max(dt, 1e-3);
  s.y += s.climb * dt;
  if (s.y > floor) return null;
  s.y = floor;
  return { kind: 'landed', drop: landingDrop(s.speed, -s.climb) };
}
