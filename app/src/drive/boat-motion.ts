// A rowing boat: the stroke pushes it, the water slows it, the bank stops it and the shallows
// let it slide back off. Pure.

/** One stroke, s: the clip `row` of the humans repository has the same length. */
export const STROKE_S = 2;
/** The blades pull between these moments of the stroke, s. */
const PULL_FROM_S = 0.25;
const PULL_TO_S = 0.95;
const PULL_MPS2 = 2.6;
const DRAG_PER_S = 0.55;
const TURN_RAD_PER_S = 0.75;
/** Water the hull needs under it, m: under the 0.2 m that the shallow stretches are carved to. */
export const BOAT_DRAUGHT_M = 0.1;
/** Where the hull is sounded, fore and aft of the middle, m. */
const ENDS_M = 1.4;
/** A hull held by the shallows drifts off them this fast while the oars work, m/s. */
const NUDGE_MPS = 1;
/** How far around the hull deeper water is looked for, m; the nearest reach that has it wins. */
const NUDGE_REACH_M = [0.5, 1.5, 3, 6] as const;
const NUDGE_WAYS = 16;
/** Depths beyond these say nothing about which way is off the bank, m. */
const SOUND_MIN_M = -1;
const SOUND_MAX_M = 2 * BOAT_DRAUGHT_M;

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

/** Unit direction that puts more water under a hull heading `yaw`, or null if none does. */
function deeper(
  boat: BoatState,
  yaw: number,
  depth: (x: number, z: number) => number,
): [number, number] | null {
  const dx = -Math.sin(yaw) * ENDS_M;
  const dz = -Math.cos(yaw) * ENDS_M;
  const water = (x: number, z: number): number =>
    Math.max(SOUND_MIN_M, Math.min(SOUND_MAX_M, depth(x, z)));
  const score = (x: number, z: number): number =>
    water(x + dx, z + dz) + water(x, z) + water(x - dx, z - dz);
  const here = score(boat.x, boat.z);
  for (const reach of NUDGE_REACH_M) {
    let best = here + 1e-4;
    let way: [number, number] | null = null;
    for (let i = 0; i < NUDGE_WAYS; i++) {
      const angle = (i / NUDGE_WAYS) * Math.PI * 2;
      const [x, z] = [Math.cos(angle), Math.sin(angle)];
      const found = score(boat.x + x * reach, boat.z + z * reach);
      if (found > best) [best, way] = [found, [x, z]];
    }
    if (way) return way;
  }
  return null;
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
  // Aground already: what brings it to deeper water is allowed.
  if (next >= BOAT_DRAUGHT_M || next > now + 1e-4) {
    boat.x = x;
    boat.z = z;
    boat.yaw = yaw;
    return;
  }
  boat.speed = 0;
  if (row === 0 && turn === 0) return;
  // Blocked: turn on the spot if the ends stay as wet, and slide off the shallows.
  if (turn !== 0 && underHull(boat.x, boat.z, yaw, depth) >= Math.min(now, BOAT_DRAUGHT_M))
    boat.yaw = yaw;
  else if (turn === 0 && now >= BOAT_DRAUGHT_M) return;
  // Room is looked for where the ends are heading, so a turn blocked by a bank makes its way.
  const off = deeper(boat, yaw, depth);
  if (!off) return;
  boat.x += off[0] * NUDGE_MPS * dt;
  boat.z += off[1] * NUDGE_MPS * dt;
}
