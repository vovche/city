// Where bushes stand: at most one per square of 4 m, chosen from what the survey knows about its
// place. The same square always gives the same bush. Pure.
import { GROUND_KIND } from '../city/ground-kinds';
import {
  DISTANCE_STEP_M,
  EDGE_FROM_M,
  FENCE_BIT,
  HEIGHT_FROM_M,
  WILD_SHIFT,
} from './ground-survey';

export interface BushSpecies {
  picture: string;
  /** Height and half of the width, smallest and largest, m. */
  height: readonly [number, number];
  half: readonly [number, number];
  /** Brightness of the picture as a plant. */
  own: number;
}

export const BUSHES = [
  { picture: 'lilac', height: [1.5, 2.6], half: [0.8, 1.35], own: 0.92 },
  { picture: 'currant', height: [0.8, 1.3], half: [0.55, 0.85], own: 0.6 },
  { picture: 'rose', height: [0.7, 1.15], half: [0.4, 0.65], own: 0.85 },
  { picture: 'box', height: [0.6, 1.1], half: [0.45, 0.75], own: 0.6 },
  { picture: 'fruit', height: [1.1, 2.1], half: [0.7, 1.2], own: 0.8 },
] as const satisfies readonly BushSpecies[];
const [LILAC, CURRANT, ROSE, BOX, SHRUB] = [0, 1, 2, 3, 4] as const;

/** Side of the square that holds one bush at most, m. */
export const BUSH_CELL_M = 4;

/** The pitch and the stands of «Нафтовик» in Okhtyrka: to the survey they are a lawn like any other.
 *  The middle, the way along the pitch and half of each side, m. */
const STADIUM = { x: 206, z: 1449.5, alongX: -0.4116, alongZ: 0.9114, long: 45, wide: 38 } as const;

export function onStadium(x: number, z: number): boolean {
  const [dx, dz] = [x - STADIUM.x, z - STADIUM.z];
  return (
    Math.abs(dx * STADIUM.alongX + dz * STADIUM.alongZ) < STADIUM.long &&
    Math.abs(dx * STADIUM.alongZ - dz * STADIUM.alongX) < STADIUM.wide
  );
}

/** 0..1 from a square of the world and a number of the question asked. */
export function chanceAt(x: number, z: number, salt: number): number {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(z, 0x165667b1) ^ Math.imul(salt, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth 0..1 over tens of metres: some streets have many bushes, others none. */
export function bushiness(x: number, z: number): number {
  const [gx, gz] = [x / 37, z / 37];
  const [ix, iz] = [Math.floor(gx), Math.floor(gz)];
  const [fx, fz] = [gx - ix, gz - iz];
  const at = (dx: number, dz: number): number => chanceAt(ix + dx, iz + dz, 71);
  return (
    (1 - fz) * ((1 - fx) * at(0, 0) + fx * at(1, 0)) + fz * ((1 - fx) * at(0, 1) + fx * at(1, 1))
  );
}

/** Chance of a bush and which ones, by what the ground is. */
function wanted(word: number, rich: number): readonly [number, readonly number[]] | null {
  const kind = (word >>> 16) & 15;
  const wild = (word >>> (16 + WILD_SHIFT)) & 7;
  const edge = ((word >>> 24) & 15) * DISTANCE_STEP_M + EDGE_FROM_M;
  const wall = (word >>> 28) * DISTANCE_STEP_M;
  if (edge < 1) return null;
  if (kind === GROUND_KIND.forest) return [0.1 + 0.2 * rich, [SHRUB, SHRUB, LILAC]];
  if (kind === GROUND_KIND.bank) return [0.1, [SHRUB]];
  if (kind !== GROUND_KIND.lawn && kind !== GROUND_KIND.meadow) return null;
  if (wall < 0.8) return null;
  if (wall < 2.2)
    return ((word >>> 16) & FENCE_BIT) !== 0
      ? [0.55 * rich, [LILAC, CURRANT, CURRANT, ROSE, SHRUB]]
      : [0.5 * rich, [LILAC, ROSE, BOX, BOX, LILAC]];
  if (wild < 3) return [0.05 * rich, [CURRANT, CURRANT, ROSE, SHRUB]];
  return [0.05 * rich, [SHRUB, SHRUB, LILAC]];
}

/**
 * Writes the bush of a square to `out` at `at`: x, height of the ground, z, number of the species
 * plus a seed 0..1. False where none stands. `wordAt` reads the survey.
 */
export function planBush(
  cx: number,
  cz: number,
  wordAt: (x: number, z: number) => number,
  out: Float32Array,
  at: number,
): boolean {
  const x = (cx + 0.15 + 0.7 * chanceAt(cx, cz, 1)) * BUSH_CELL_M;
  const z = (cz + 0.15 + 0.7 * chanceAt(cx, cz, 2)) * BUSH_CELL_M;
  const word = wordAt(x, z);
  if (!word || onStadium(x, z)) return false;
  const rich = Math.min(1, Math.max(0, bushiness(x, z) * 1.8 - 0.5));
  const plan = wanted(word, rich);
  if (!plan || chanceAt(cx, cz, 3) >= plan[0]) return false;
  const [, choice] = plan;
  out[at] = x;
  out[at + 1] = (word & 65535) * 0.01 + HEIGHT_FROM_M;
  out[at + 2] = z;
  out[at + 3] =
    choice[Math.floor(chanceAt(cx, cz, 4) * choice.length)]! + 0.02 + 0.96 * chanceAt(cx, cz, 5);
  return true;
}
