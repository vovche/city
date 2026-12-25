// Pure knockdown state for simulated pedestrians: contact with a moving vehicle
// makes them tip over, lie briefly, get up and walk on. No Babylon imports.
import { hitsPerson, type ImpactPoint, type MovingBody } from '../drive/impact-geometry';

const FALL_S = 0.35;
const LIE_S = 1.4;
const RISE_S = 0.9;
const DOWN_S = FALL_S + LIE_S;
export const KNOCKDOWN_S = FALL_S + LIE_S + RISE_S;
/** Grace time after getting up, so lingering contact cannot chain-stun. */
export const IMMUNE_S = 1.5;
/** Extra broad-phase margin around a vehicle sweep. */
const REACH_MARGIN_M = 1;
const MIN_TRAVEL_M = 1e-4;

export interface Knockdown {
  elapsedS: number;
  /** Unit horizontal direction the body tips towards. */
  dirX: number;
  dirZ: number;
  /** Time spent held on the ground because something occupies the space to get up in. */
  blockedS?: number;
  /** Beaten: stays down until taken away. */
  held?: boolean;
}

export interface Knockable {
  knock: Knockdown | null;
  immuneS: number;
}

/** 0 upright, 1 flat on the ground: quick accelerating fall, rest, smooth rise. */
export function fallAmount(elapsedS: number): number {
  if (elapsedS < FALL_S) return (Math.max(0, elapsedS) / FALL_S) ** 2;
  const rise = Math.min(1, Math.max(0, (elapsedS - DOWN_S) / RISE_S));
  return 1 - rise * rise * (3 - 2 * rise);
}

/**
 * Advances timers; true while the person is down and must not walk. A blocked person
 * does not get up: a rise already under way sinks back to the lying pose.
 */
export function advanceKnockdown(person: Knockable, dt: number, blocked = false): boolean {
  if (!person.knock) {
    person.immuneS = Math.max(0, person.immuneS - dt);
    return false;
  }
  const elapsedS = person.knock.elapsedS;
  if (person.knock.held) {
    person.knock.elapsedS = Math.min(DOWN_S, elapsedS + dt);
    return true;
  }
  if (blocked && elapsedS + dt > DOWN_S) {
    person.knock.elapsedS = Math.max(DOWN_S, elapsedS - dt);
    person.knock.blockedS = (person.knock.blockedS ?? 0) + dt;
    return true;
  }
  person.knock.blockedS = 0;
  person.knock.elapsedS += dt;
  if (person.knock.elapsedS < KNOCKDOWN_S) return true;
  person.knock = null;
  person.immuneS = IMMUNE_S;
  return false;
}

/** Knocks the person over if a vehicle sweep touches their path during this step. */
export function detectKnockdown(
  person: Knockable,
  from: ImpactPoint,
  to: ImpactPoint,
  height: number,
  vehicles: readonly MovingBody[],
): void {
  if (person.knock || person.immuneS > 0) return;
  for (const body of vehicles) {
    const travelX = body.to.x - body.from.x;
    const travelZ = body.to.z - body.from.z;
    const travel = Math.hypot(travelX, travelZ);
    const reach = (body.length + body.width) / 2 + travel + REACH_MARGIN_M;
    if (Math.abs(to.x - body.to.x) > reach || Math.abs(to.z - body.to.z) > reach) continue;
    if (!hitsPerson(body, from, to, undefined, height)) continue;
    // Tip along the vehicle's motion; a turn on the spot pushes away from its centre.
    let x = travelX;
    let z = travelZ;
    if (travel < MIN_TRAVEL_M) {
      x = to.x - body.to.x;
      z = to.z - body.to.z;
    }
    const length = Math.hypot(x, z);
    person.knock = {
      elapsedS: 0,
      dirX: length > 0 ? x / length : 0,
      dirZ: length > 0 ? z / length : 1,
    };
    return;
  }
}

const PASS_M = 0.35;
const SLIDE_MPS = 1.8;

/** Keeps somebody who crosses the road out of a standing car: they go along its side to an end. */
export function besideCar(
  { to: { x: carX, z: carZ, yaw }, length, width }: MovingBody,
  at: { x: number; z: number },
  dt: number,
): { x: number; z: number } {
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  const across = (at.x - carX) * cos - (at.z - carZ) * sin;
  const along = (at.x - carX) * sin + (at.z - carZ) * cos;
  const side = width / 2 + PASS_M;
  const end = length / 2 + PASS_M;
  if (Math.abs(across) >= side || Math.abs(along) >= end) return at;
  const x = across < 0 ? -side : side;
  const z = along + (along < 0 ? -SLIDE_MPS : SLIDE_MPS) * dt;
  return { x: carX + x * cos + z * sin, z: carZ - x * sin + z * cos };
}
