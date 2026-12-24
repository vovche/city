// What stands in the yards of a plan cell: the places the ground map keeps free, and small things
// that every second household has. Pure: the same yard always gets the same things.
import { chance } from '../ground-map/plan-math';
import type { Plot, Spot, SpotKind } from '../ground-map/plan-types';

/** A thing by name that still has to prove that it fits. */
export interface Wish {
  name: string;
  x: number;
  z: number;
  yaw: number;
  /** 0-1 */
  seed: number;
  /** It may stand on the trodden verge of the street. */
  onVerge?: boolean;
}

/** Models for a place of the plan; one of them by the seed. */
const MODELS: Partial<Record<SpotKind, readonly string[]>> = {
  shed: ['shed_a', 'shed_b', 'shed_c', 'shed_a', 'shed_b'],
  greenhouse: ['greenhouse'],
  woodpile: ['woodpile', 'woodpile', 'log_heap'],
  well: ['well', 'well', 'water_pump'],
  kennel: ['kennel'],
  table: ['table_yard', 'table_yard', 'arbour'],
  compost: ['compost'],
  swing: ['swing'],
  slide: ['slide'],
  sandbox: ['sandbox'],
  climbing_arch: ['climbing_arch', 'climbing_wall', 'carousel', 'seesaw'],
  bench: ['bench_a', 'bench_b'],
  carpet_frame: ['carpet_frame'],
  drying_rack: ['drying_rack'],
};

export function wishOfSpot({ kind, x, z, yaw, seed }: Spot): Wish | null {
  const models = MODELS[kind];
  if (!models) return null;
  const roll = chance(seed, Math.round(x * 8) ^ Math.round(z * 8));
  return { name: models[Math.floor(roll * models.length)]!, x, z, yaw, seed: chance(seed, 77) };
}

/** Where the yard behind a house is taken to end, m behind the house. */
const YARD_M = 7;
const QUARTER = Math.PI / 2;

/** Things the ground map has no place for, in the order in which they may take their places. */
export function wishesOfPlot(plot: Plot): Wish[] {
  const { left, right, front, back, halfS, halfB, ux, uz, vx, vz, gate, drive } = plot;
  const roll = (n: number): number => chance(plot.seed, n + 5000);
  const wishes: Wish[] = [];
  const facingStreet = Math.atan2(vx, vz);
  /** `turn`: quarter turns from "front to the street"; positive ones look to the left border. */
  const want = (share: number, name: string, s: number, b: number, turn = 0): void => {
    const n = wishes.length * 7 + name.length + Math.round(share * 1000);
    if (roll(n) > share) return;
    wishes.push({
      name,
      x: plot.x + ux * s + vx * b,
      z: plot.z + uz * s + vz * b,
      yaw: facingStreet + turn * QUARTER + (roll(n + 1) - 0.5) * 0.12,
      seed: roll(n + 2),
    });
  };
  /** The side with the drive, and the quiet one. */
  const busy = drive === null ? (right > -left ? 1 : -1) : Math.sign(drive);
  const quiet = -busy;
  const quietEdge = quiet > 0 ? right : left;
  const depth = back - halfB;
  const yard = Math.min(depth, YARD_M);

  // In front: a bench for the evening by the gate, flowers under the windows.
  want(0.4, 'bench_b', gate + quiet * 2.1, front - 0.4);
  for (const bench of wishes) bench.onVerge = true;
  want(0.16, 'flower_bed', quiet * halfS * 0.4, front + 1.5);
  want(0.08, 'swan_bed', gate + quiet * 1.5, front + 1.3);
  // Along the house.
  want(0.55, 'barrel', quiet * (halfS + 0.45), halfB - 0.5);
  want(0.2, 'bicycle', quiet * (halfS + 0.35), -halfB * 0.3, 1);
  if (depth < 6) return wishes;
  // The yard behind it.
  want(0.22, 'swing', busy * halfS * 0.5, halfB + yard * 0.7);
  want(0.4, 'drying_rack', quiet * halfS * 0.2, halfB + yard + 0.4);
  want(0.14, 'sandbox', busy * (halfS + 0.6), halfB + yard * 0.8);
  want(0.2, 'summer_shower', quietEdge - quiet * 1.2, halfB + 1);
  want(0.35, 'wheelbarrow', quiet * halfS * 0.7, halfB + yard * 0.6, 1.3);
  if (depth < 13) return wishes;
  // The garden.
  want(0.35, 'greenhouse', busy * Math.min(halfS, Math.abs(right - left) / 4), halfB + yard + 5.2);
  want(0.16, 'cellar', busy * halfS, halfB + yard + 2.4);
  want(0.3, 'outhouse', quietEdge - quiet * 1.3, halfB + yard + 4);
  want(0.1, 'beehives', quietEdge - quiet * 2.2, back - 3, 2);
  want(0.16, 'scarecrow', busy * halfS * 0.3, halfB + depth * 0.65);
  want(0.06, 'haystack', busy * halfS * 0.6, back - 2.5);
  return wishes;
}
