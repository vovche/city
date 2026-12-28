// Pure knockdown state for simulated pedestrians: contact with a moving vehicle
// makes them tip over, lie briefly, get up and walk on. No Babylon imports.
import { hitsPerson, type ImpactPoint, type MovingBody } from '../drive/impact-geometry';
import { DOWN_S, RUN_OVER_S } from '../drive/run-over';

export const KNOCKDOWN_S = RUN_OVER_S;
/** Grace time after getting up, so lingering contact cannot chain-stun. */
export const IMMUNE_S = 1.5;
/** Extra broad-phase margin around a vehicle sweep. */
const REACH_MARGIN_M = 1;
const MIN_TRAVEL_M = 1e-4;
const ROW_M = 24;
const ROW_COUNT = 32; // Power of two for wrapping negative and distant coordinates.
// Keep rounded endpoints away from the coarse cutoff. Exact tests still decide contact.
const INDEX_PAD_M = 1;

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

// The sum of the travel along both axes bounds the straight-line travel, even on a diagonal.
function sweepBound(body: MovingBody): number {
  return (
    (body.length + body.width) / 2 +
    Math.abs(body.to.x - body.from.x) +
    Math.abs(body.to.z - body.from.z) +
    REACH_MARGIN_M +
    INDEX_PAD_M
  );
}

/** Reuse the same rows for noticing a car before walking and checking contact afterwards. */
export function createPedestrianSweeps(noticeM: number) {
  const rows = Array.from({ length: ROW_COUNT }, () => [] as MovingBody[]);
  const at = (z: number): readonly MovingBody[] => rows[Math.floor(z / ROW_M) & (ROW_COUNT - 1)]!;
  return (vehicles: readonly MovingBody[]) => {
    for (const row of rows) row.length = 0;
    for (const body of vehicles) {
      const reach = Math.max(noticeM + INDEX_PAD_M, sweepBound(body));
      const first = Math.floor((body.to.z - reach) / ROW_M);
      const last = Math.floor((body.to.z + reach) / ROW_M);
      // Wrapping only adds distant candidates. Even a very long sweep enters each row
      // once, so vehicles stay in source order and the first contact still wins.
      const count = Math.min(ROW_COUNT, last - first + 1);
      for (let i = 0; i < count; i++) rows[(first + i) & (ROW_COUNT - 1)]!.push(body);
    }
    return at;
  };
}

/** Knocks the person over if a vehicle sweep touches their path during this step. */
export function detectKnockdown(
  person: Knockable,
  from: ImpactPoint,
  to: ImpactPoint,
  height: number,
  vehicles: readonly MovingBody[],
  protectedFromPolice = false,
): MovingBody | undefined {
  if (person.knock || person.immuneS > 0) return;
  for (const body of vehicles) {
    if (protectedFromPolice && body.police) continue;
    const dx = Math.abs(to.x - body.to.x);
    if (dx > sweepBound(body)) continue;
    const travelX = body.to.x - body.from.x;
    const travelZ = body.to.z - body.from.z;
    const travel = Math.hypot(travelX, travelZ);
    const reach = (body.length + body.width) / 2 + travel + REACH_MARGIN_M;
    if (dx > reach || Math.abs(to.z - body.to.z) > reach) continue;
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
    return body;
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
