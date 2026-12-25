// Where the rowing boats lie: one every few kilometres of river, taken from the map's river lines
// (tools/boats/place.ts), and pulled half onto the bank by the water the game really draws. Pure.

export type Point = readonly [x: number, z: number];

export interface BoatSpot {
  /** Middle of the river, m. */
  x: number;
  z: number;
  /** Unit direction of the river there. */
  tx: number;
  tz: number;
  river: string;
}

export const BOAT_SPACING_M = 2500;
/** The first boat of a river lies this far from its end, m. */
export const FIRST_BOAT_M = 600;
/** Map ways closer than this at their ends are one river, m. */
const JOIN_M = 60;
/** No two boats closer than this, where river arms meet, m. */
const APART_M = 600;

const gap = (a: Point, b: Point): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Joins the ways of one river end to end; the order of the input does not matter. */
export function chainLines(lines: readonly (readonly Point[])[]): Point[][] {
  const rest = lines
    .filter(line => line.length > 1)
    .map(line => [...line])
    .sort((a, b) => a[0]![0] - b[0]![0] || a[0]![1] - b[0]![1]);
  const chains: Point[][] = [];
  while (rest.length) {
    let chain = rest.shift()!;
    for (let grown = true; grown;) {
      grown = false;
      for (let i = 0; i < rest.length; i++) {
        const next = rest[i]!;
        const [head, tail] = [chain[0]!, chain.at(-1)!];
        if (gap(tail, next[0]!) <= JOIN_M) chain = [...chain, ...next.slice(1)];
        else if (gap(tail, next.at(-1)!) <= JOIN_M) chain = [...chain, ...next.reverse().slice(1)];
        else if (gap(head, next.at(-1)!) <= JOIN_M) chain = [...next, ...chain.slice(1)];
        else if (gap(head, next[0]!) <= JOIN_M) chain = [...next.reverse(), ...chain.slice(1)];
        else continue;
        rest.splice(i, 1);
        grown = true;
        break;
      }
    }
    chains.push(chain);
  }
  return chains;
}

/** A spot every `BOAT_SPACING_M` along each river, only inside ±`halfMap`. */
export function placeBoats(
  rivers: ReadonlyMap<string, readonly (readonly Point[])[]>,
  halfMap: number,
): BoatSpot[] {
  const spots: BoatSpot[] = [];
  for (const river of [...rivers.keys()].sort())
    for (const chain of chainLines(rivers.get(river)!)) {
      let walked = 0;
      let due = FIRST_BOAT_M;
      for (let i = 1; i < chain.length; i++) {
        const [ax, az] = chain[i - 1]!;
        const [bx, bz] = chain[i]!;
        const length = Math.hypot(bx - ax, bz - az);
        for (; length > 0 && walked + length >= due; due += BOAT_SPACING_M) {
          const share = (due - walked) / length;
          const x = ax + (bx - ax) * share;
          const z = az + (bz - az) * share;
          if (Math.abs(x) > halfMap || Math.abs(z) > halfMap) continue;
          if (spots.some(other => Math.hypot(other.x - x, other.z - z) < APART_M)) continue;
          spots.push({
            x: Math.round(x),
            z: Math.round(z),
            tx: Math.round(((bx - ax) / length) * 1000) / 1000,
            tz: Math.round(((bz - az) / length) * 1000) / 1000,
            river,
          });
        }
        walked += length;
      }
    }
  return spots;
}

export interface Beached {
  /** Middle of the boat, on the waterline: the bow is on land, the stern in the water. */
  x: number;
  z: number;
  /** The bow looks up the bank. */
  yaw: number;
}

const BANK_STEP_M = 0.5;
const BANK_REACH_M = 40;
/** Dry ground the bow needs beyond the waterline, m. */
const DRY_M = 2.5;

/**
 * The waterline across the river from a spot: the first side with dry, usable ground for the bow.
 * `depth` is the water over the ground, ≤ 0 on land; `usable` rejects walls and houses.
 */
export function beachBoat(
  spot: BoatSpot,
  depth: (x: number, z: number) => number,
  usable: (x: number, z: number) => boolean,
): Beached | null {
  if (!(depth(spot.x, spot.z) > 0)) return null;
  for (const side of [1, -1]) {
    const nx = -spot.tz * side;
    const nz = spot.tx * side;
    for (let far = BANK_STEP_M; far <= BANK_REACH_M; far += BANK_STEP_M) {
      const x = spot.x + nx * far;
      const z = spot.z + nz * far;
      if (depth(x, z) > 0) continue;
      const bowX = x + nx * DRY_M;
      const bowZ = z + nz * DRY_M;
      if (depth(bowX, bowZ) > 0 || !usable(bowX, bowZ) || !usable(x, z)) break;
      // Yaw 0 looks to −z.
      return { x, z, yaw: Math.atan2(-nx, -nz) };
    }
  }
  return null;
}
