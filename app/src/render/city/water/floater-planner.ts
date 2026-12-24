// Ducks on calm water and a few boats at the shores of lakes. Pure, worker.
import { hash } from './place-noise';
import type { ShoreField } from './shore-field';

export const FLOATER = { drake: 0, hen: 1, boat: 2 } as const;
/** x, y of the water, z, kind, turn (radians), seed 0..1. */
export const FLOATER_FLOATS = 6;

/** Share of the squares of lake shore with a flock, and with a boat. */
const FLOCKS = 0.42;
const FLOCKS_ON_RIVERS = 0.16;
const BOATS = 0.1;
/** Room a duck needs to swim its rounds, m from the edge. */
const DUCK_ROOM_M = 2.6;
/** A boat lies this far out, m. */
const BOAT_FROM_M = 1.5;
const BOAT_TO_M = 2.6;
const TRIES = 40;

/** What floats in the square with this corner. */
export function planFloaters(
  field: ShoreField,
  cornerX: number,
  cornerZ: number,
  side: number,
): Float32Array {
  const [seedX, seedZ] = [Math.round(cornerX), Math.round(cornerZ)];
  const dice = (n: number): number => hash(seedX, seedZ, 7000 + n);
  const out: number[] = [];

  /** First try whose distance from the edge fits. */
  function find(from: number, to: number, n: number): [x: number, z: number, d: number] | null {
    for (let i = 0; i < TRIES; i++) {
      const x = cornerX + dice(n + i * 2) * side;
      const z = cornerZ + dice(n + i * 2 + 1) * side;
      const inside = field.insideAt(x, z);
      if (inside > from && inside < to) return [x, z, inside];
    }
    return null;
  }

  const middle = field.insideAt(cornerX + side / 2, cornerZ + side / 2);
  // Squares far from any shore are all water or all land.
  if (Math.abs(middle) > 12.5 && !find(-12, 12, 300)) return new Float32Array(0);

  const flock = dice(0) < FLOCKS ? find(DUCK_ROOM_M + 0.6, 10, 10) : null;
  if (flock) {
    const water = field.waterNear(...flock);
    const count = 2 + Math.floor(dice(1) * 4);
    for (let i = 0; water && i < count; i++) {
      if (!water.still && dice(0) > FLOCKS_ON_RIVERS) break;
      const x = flock[0] + (dice(100 + i) - 0.5) * 7;
      const z = flock[1] + (dice(120 + i) - 0.5) * 7;
      if (field.insideAt(x, z) < DUCK_ROOM_M) continue;
      const kind = i % 2 ? FLOATER.hen : FLOATER.drake;
      out.push(x, water.level, z, kind, dice(140 + i) * 6.283, dice(160 + i));
    }
  }

  const berth = dice(2) < BOATS ? find(BOAT_FROM_M, BOAT_TO_M, 200) : null;
  const water = berth && field.waterNear(...berth);
  if (water?.still) {
    // The bow looks at the shore, a little askew.
    const dx = field.insideAt(berth![0] - 1, berth![1]) - field.insideAt(berth![0] + 1, berth![1]);
    const dz = field.insideAt(berth![0], berth![1] - 1) - field.insideAt(berth![0], berth![1] + 1);
    const turn = Math.atan2(dz, dx) + (dice(3) - 0.5) * 0.9;
    out.push(berth![0], water.level, berth![1], FLOATER.boat, turn, dice(4));
  }
  return Float32Array.from(out);
}

/** Reeds leave room around a boat. */
export function nearBoat(floaters: Float32Array, x: number, z: number): boolean {
  for (let i = 0; i < floaters.length; i += FLOATER_FLOATS)
    if (
      floaters[i + 3] === FLOATER.boat &&
      Math.hypot(floaters[i]! - x, floaters[i + 2]! - z) < 3.4
    )
      return true;
  return false;
}
