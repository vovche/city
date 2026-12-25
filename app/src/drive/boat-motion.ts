// A rowing boat: the stroke pushes it, the water slows it, the bank stops it. Pure.

/** One stroke, s: the clip `row` of the humans repository has the same length. */
export const STROKE_S = 2;
/** The blades pull between these moments of the stroke, s. */
const PULL_FROM_S = 0.25;
const PULL_TO_S = 0.95;
const PULL_MPS2 = 2.6;
const DRAG_PER_S = 0.55;
const TURN_RAD_PER_S = 0.75;
/** Water the hull needs under it, m. */
export const BOAT_DRAUGHT_M = 0.2;
/** Where the hull is sounded, fore and aft of the middle, m. */
const ENDS_M = 1.4;

export interface BoatState {
  x: number;
  z: number;
  yaw: number;
  /** Along the bow, m/s; negative = backing. */
  speed: number;
  /** Moment of the stroke, s. */
  stroke: number;
}

/** The shallowest water under the hull, m. */
export function underHull(
  x: number,
  z: number,
  yaw: number,
  depth: (x: number, z: number) => number,
): number {
  const dx = -Math.sin(yaw) * ENDS_M;
  const dz = -Math.cos(yaw) * ENDS_M;
  return Math.min(depth(x + dx, z + dz), depth(x, z), depth(x - dx, z - dz));
}

/** One step. `row` −1…1 pulls forward or backs, `turn` −1…1 (+ = right). */
export function stepBoat(
  boat: BoatState,
  row: number,
  turn: number,
  dt: number,
  depth: (x: number, z: number) => number,
): void {
  const way = Math.sign(row);
  if (row !== 0 || turn !== 0) {
    boat.stroke = (boat.stroke + (way < 0 ? -dt : dt) + STROKE_S) % STROKE_S;
  } else if (boat.stroke > 0.05) {
    // The oars finish the stroke and rest at the catch.
    boat.stroke = (boat.stroke + dt) % STROKE_S;
    if (boat.stroke < dt * 2) boat.stroke = 0;
  }
  const pulling = boat.stroke >= PULL_FROM_S && boat.stroke < PULL_TO_S;
  if (pulling) boat.speed += way * PULL_MPS2 * dt;
  boat.speed *= Math.exp(-DRAG_PER_S * dt);
  const yaw = boat.yaw - turn * TURN_RAD_PER_S * dt;
  const x = boat.x - Math.sin(yaw) * boat.speed * dt;
  const z = boat.z - Math.cos(yaw) * boat.speed * dt;
  const now = underHull(boat.x, boat.z, boat.yaw, depth);
  const next = underHull(x, z, yaw, depth);
  // Aground already: only what brings it to deeper water is allowed.
  if (next >= BOAT_DRAUGHT_M || next > now + 1e-4) {
    boat.x = x;
    boat.z = z;
    boat.yaw = yaw;
  } else boat.speed = 0;
}
