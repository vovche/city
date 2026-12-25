// Whom the player means: the person nearest to a line of sight or a tap. Pure.
import { PEOPLE_VARIANTS } from './avatars/people-variants';
import { canFight, type Spot } from './pedestrian-deeds';
import { pedestrianHeight } from './pedestrian-place';
import type { SimPed } from './pedestrian-sim';

/** From the eye along a unit direction, world axes. */
export interface Sight {
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
}
export interface PersonHit {
  id: number;
  /** Way from the player, m. */
  distance: number;
  /** Only grown people are ever hit; others just get a fright. */
  rough: boolean;
}

const hitOf = ({ id, variantId }: SimPed, distance: number): PersonHit => ({
  id,
  distance,
  rough: canFight(PEOPLE_VARIANTS[variantId]!.category),
});

/** Where the player stands: who is on the bridge above is not near. */
export interface Feet extends Spot {
  y: number;
}
const SAME_FLOOR_M = 1.3;

/** A finger is not exact: a person is this much wider than they look, m, and more far away. */
const WIDE_M = 0.45;
const WIDE_PER_M = 0.03;
/** Points up a body that are tried, shares of its height. */
const TRIED = [0.2, 0.5, 0.85];

export function nearestOnRay(
  people: Iterable<SimPed>,
  sight: Sight,
  from: Feet,
  reach: number,
): PersonHit | null {
  let best: PersonHit | null = null;
  let least = 1;
  for (const ped of people) {
    const distance = Math.hypot(ped.x - from.x, ped.z - from.z);
    if (distance > reach || Math.abs(ped.y - from.y) > SAME_FLOOR_M) continue;
    if (ped.knock || ped.deed?.kind === 'scene') continue;
    const tall = pedestrianHeight(ped.variantId);
    for (const share of TRIED) {
      const x = ped.x - sight.x;
      const y = ped.y + tall * share - sight.y;
      const z = ped.z - sight.z;
      const along = x * sight.dx + y * sight.dy + z * sight.dz;
      if (along <= 0) continue;
      const off = Math.sqrt(Math.max(0, x * x + y * y + z * z - along * along));
      const miss = off / (WIDE_M + WIDE_PER_M * along);
      if (miss >= least) continue;
      least = miss;
      best = hitOf(ped, distance);
    }
  }
  return best;
}

/** Half of the angle in front of the player, as its cosine. */
const FRONT_COS = 0.5;

/** For a mouse that only gives the direction: the nearest one ahead of (yaw 0 looks to −z). */
export function nearestInFront(
  people: Iterable<SimPed>,
  from: Feet,
  yaw: number,
  reach: number,
): PersonHit | null {
  let best: PersonHit | null = null;
  for (const ped of people) {
    const x = ped.x - from.x;
    const z = ped.z - from.z;
    const distance = Math.hypot(x, z);
    if (distance > (best?.distance ?? reach)) continue;
    if (Math.abs(ped.y - from.y) > SAME_FLOOR_M || ped.knock || ped.deed?.kind === 'scene')
      continue;
    if (-Math.sin(yaw) * x - Math.cos(yaw) * z < FRONT_COS * distance) continue;
    best = hitOf(ped, distance);
  }
  return best;
}
