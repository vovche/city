// Fire ladders of the multi-storey buildings: where one can take hold of one and how one climbs it.
// Placement comes from ladders.json (tools/ladders). Pure, so unit tests drive it.

/** Climbing speed, m/s. */
export const CLIMB_SPEED_MPS = 1.6;
/** Where the climber's middle is, out from the wall, m. */
export const CLIMB_OUT_M = 0.35;
/** A climber who lets go is this far out, clear of the wall, m. */
const DROP_OUT_M = 0.45;
/** Where one stands after stepping onto the roof, in from the wall, m. */
const DECK_IN_M = 0.7;
/** The feet go this far above a flat roof before stepping over the parapet, m. */
export const OVER_PARAPET_M = 0.5;
const FOOT_REACH_M = 1.2;
const FOOT_LEVEL_M = 1.5;
const TOP_REACH_M = 1.3;
const TOP_LEVEL_M = 0.8;
const CELL_M = 64;
const KEY_STRIDE = 2 ** 26;

export interface Ladder {
  /** The point on the wall. */
  x: number;
  z: number;
  /** Unit normal of the wall, away from the building. */
  nx: number;
  nz: number;
  /** Top of the wall: the deck of a flat roof or the eave of a pitched one. */
  top: number;
  /** One can step off onto the roof. */
  flat: boolean;
}

export interface Ladders {
  all: readonly Ladder[];
  /** The ladder whose foot the walker stands at. */
  atFoot(
    x: number,
    y: number,
    z: number,
    groundAt: (x: number, z: number) => number,
  ): Ladder | null;
  /** The ladder whose upper end is within reach of somebody on its roof. */
  atTop(x: number, y: number, z: number): Ladder | null;
}

export const footOf = (l: Ladder) => ({ x: l.x + l.nx * CLIMB_OUT_M, z: l.z + l.nz * CLIMB_OUT_M });
export const dropOf = (l: Ladder) => ({ x: l.x + l.nx * DROP_OUT_M, z: l.z + l.nz * DROP_OUT_M });
export const deckOf = (l: Ladder) => ({ x: l.x - l.nx * DECK_IN_M, z: l.z - l.nz * DECK_IN_M });
/** Yaw of a climber: facing the wall. */
export const climbYaw = (l: Ladder) => Math.atan2(l.nx, l.nz);
/** How high the feet can get on a ladder. */
export const climbLimit = (l: Ladder) => (l.flat ? l.top + OVER_PARAPET_M : l.top);

export function ladderOfRow(row: readonly number[]): Ladder {
  const nx = row[2]! / 100;
  const nz = row[3]! / 100;
  const length = Math.hypot(nx, nz) || 1;
  return {
    x: row[0]! / 10,
    z: row[1]! / 10,
    nx: nx / length,
    nz: nz / length,
    top: row[4]! / 10,
    flat: row[5] === 1,
  };
}

export function createLadders(rows: readonly (readonly number[])[]): Ladders {
  const all = rows.map(ladderOfRow);
  const cells = new Map<number, Ladder[]>();
  for (const ladder of all) {
    const key = Math.floor(ladder.x / CELL_M) * KEY_STRIDE + Math.floor(ladder.z / CELL_M);
    const list = cells.get(key);
    if (list) list.push(ladder);
    else cells.set(key, [ladder]);
  }
  const nearest = (
    x: number,
    z: number,
    reach: number,
    at: (l: Ladder) => { x: number; z: number },
    fits: (l: Ladder) => boolean,
  ): Ladder | null => {
    let best: Ladder | null = null;
    let bestDistance = reach;
    const cx = Math.floor(x / CELL_M);
    const cz = Math.floor(z / CELL_M);
    for (let ix = cx - 1; ix <= cx + 1; ix++)
      for (let iz = cz - 1; iz <= cz + 1; iz++)
        for (const ladder of cells.get(ix * KEY_STRIDE + iz) ?? []) {
          const point = at(ladder);
          const distance = Math.hypot(point.x - x, point.z - z);
          if (distance <= bestDistance && fits(ladder)) {
            best = ladder;
            bestDistance = distance;
          }
        }
    return best;
  };
  return {
    all,
    atFoot(x, y, z, groundAt) {
      return nearest(x, z, FOOT_REACH_M, footOf, l => {
        const foot = footOf(l);
        return Math.abs(y - groundAt(foot.x, foot.z)) < FOOT_LEVEL_M;
      });
    },
    atTop(x, y, z) {
      return nearest(x, z, TOP_REACH_M, deckOf, l => l.flat && Math.abs(y - l.top) < TOP_LEVEL_M);
    },
  };
}
