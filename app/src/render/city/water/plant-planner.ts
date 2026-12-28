// Where reeds, bulrush, sedge and water lilies grow: belts of reeds along lakes, few in the town,
// sedge at every shore, lilies in calm water. Every place always gives the same plants. Pure, worker.
import { nearBoat, planFloaters } from './floater-planner';
import { hash, patchNoise } from './place-noise';
import type { ShoreField, ShoreRect } from './shore-field';

export const PLANT_KIND = { reed: 0, bulrush: 1, sedge: 2, lilies: 3 } as const;
export type PlantKind = (typeof PLANT_KIND)[keyof typeof PLANT_KIND];

/** Words of a plant: x, y, z, then bytes: kind, size, turn, rank. */
export const PLANT_WORDS = 4;
/** Byte 100 of the size is a plant as large as its picture says. */
export const SIZE_ONE = 100;

/** Plants are kept in squares of this side, m. */
export const PATCH_M = 64;

export interface PlantPatch {
  /** Column and row of the square, counted from the corner of the town. */
  column: number;
  row: number;
  plants: ArrayBuffer;
  /** Ducks and boats, FLOATER_FLOATS each. */
  floaters: Float32Array;
}

/** The town proper around the square: people keep its river open. */
const TOWN_M = 1500;
/** Tries per square metre of shore. */
const TRIES_M2 = 2.6;
/** Farther from the edge of the water nothing of this grows, m. */
const REACH_M = 8;
const RIVER_REEDS_M = 1.3;
const MAX_REED_CHANCE = 0.72;

export interface Shore {
  /** Metres from the edge of the water, more than zero in it. */
  inside: number;
  /** Still water: a lake or a pond. */
  still: boolean;
  /** Metres from the middle of the town. */
  fromSquare: number;
}

/** Try both kinds of shore before looking up the water. They share the same noise and dice. */
function plantKindsAt(x: number, z: number, inside: number, dice: number, fromSquare?: number) {
  let lake: PlantKind | null = null;
  let river: PlantKind | null = null;
  const lakeReedsM = 2.4 + 3 * patchNoise(x, z, 30, 3);

  // The river belt is always narrower and sparser than a lake's.
  if (inside > -1.4 && inside < lakeReedsM && dice < MAX_REED_CHANCE) {
    const stands = patchNoise(x, z, 46, 1) * 0.7 + patchNoise(x, z, 13, 2) * 0.3;
    const chance = (wanted: number) =>
      Math.min(1, Math.max(0, (wanted + 0.12 - stands) / 0.2)) * MAX_REED_CHANCE;
    if (dice < chance(0.62)) {
      lake = patchNoise(x, z, 17, 4) > 0.66 ? PLANT_KIND.bulrush : PLANT_KIND.reed;
      if (inside < RIVER_REEDS_M) {
        const distance = fromSquare ?? Math.hypot(x, z);
        const rural = Math.min(1, Math.max(0, (distance - TOWN_M) / 1500));
        if (dice < chance(0.14 + 0.3 * rural)) river = lake;
      }
    }
  }

  // Tufts of sedge stand in groups wherever the reeds left room.
  if (inside < 0.4) {
    const tufts = 0.06 + 0.7 * Math.max(0, patchNoise(x, z, 9, 6) * 1.5 - 0.5);
    if (inside > -1.1 - 0.8 * tufts && dice > 1 - tufts) {
      lake ??= PLANT_KIND.sedge;
      river ??= PLANT_KIND.sedge;
    }
  }
  if (inside > RIVER_REEDS_M + 0.7 && inside < REACH_M && dice > 0.9) {
    const calm = patchNoise(x, z, 34, 5);
    if (inside > lakeReedsM + 0.7 && calm < 0.36) lake = PLANT_KIND.lilies;
    if (calm < 0.1) river = PLANT_KIND.lilies;
  }
  return { lake, river };
}

/** What grows at a place, or null. `dice`: 0..1, new for every try. */
export function plantAt(x: number, z: number, shore: Shore, dice: number): PlantKind | null {
  const { lake, river } = plantKindsAt(x, z, shore.inside, dice, shore.fromSquare);
  return shore.still ? lake : river;
}

/** Sedge comes in all sizes, the others are much alike. */
const sizeOf = (kind: PlantKind, dice: number): number =>
  kind === PLANT_KIND.sedge ? 0.38 + 0.75 * dice * dice : 0.72 + 0.45 * dice;

/** Plants of all squares that a changed rectangle of the shore map touches. */
export function planPlants(
  field: ShoreField,
  rect: ShoreRect,
  groundAt: (x: number, z: number) => number,
): PlantPatch[] {
  const { x0, z0, texelM } = field.grid;
  const first = (texel: number): number => Math.floor((texel * texelM) / PATCH_M);
  const out: PlantPatch[] = [];
  for (let row = first(rect.z); row <= first(rect.z + rect.height); row++)
    for (let column = first(rect.x); column <= first(rect.x + rect.width); column++) {
      const floaters = planFloaters(field, x0 + column * PATCH_M, z0 + row * PATCH_M, PATCH_M);
      const plants = plantPatch(field, x0, z0, column, row, groundAt, floaters);
      out.push({ column, row, plants, floaters });
    }
  return out;
}

function plantPatch(
  field: ShoreField,
  x0: number,
  z0: number,
  column: number,
  row: number,
  groundAt: (x: number, z: number) => number,
  floaters: Float32Array,
): ArrayBuffer {
  const floats: number[] = [];
  const bytes: number[] = [];
  const spacing = 1 / Math.sqrt(TRIES_M2);
  /** Blocks without a shore are left out as a whole. */
  const block = 4;
  const steps = Math.round(block / spacing);
  for (let bz = 0; bz < PATCH_M / block; bz++)
    for (let bx = 0; bx < PATCH_M / block; bx++) {
      const cornerX = x0 + column * PATCH_M + bx * block;
      const cornerZ = z0 + row * PATCH_M + bz * block;
      const middle = field.insideAt(cornerX + block / 2, cornerZ + block / 2);
      if (Math.abs(middle) > REACH_M + block) continue;
      const seedX = Math.round(cornerX);
      const seedZ = Math.round(cornerZ);
      for (let i = 0; i < steps * steps; i++) {
        const x = cornerX + ((i % steps) + hash(seedX, seedZ, i * 5)) * (block / steps);
        const z =
          cornerZ + (Math.floor(i / steps) + hash(seedX, seedZ, i * 5 + 1)) * (block / steps);
        const inside = field.insideAt(x, z);
        if (inside < -1.8 || inside > REACH_M) continue;
        const { lake, river } = plantKindsAt(x, z, inside, hash(seedX, seedZ, i * 5 + 2));
        if (lake === null && river === null) continue;
        const water = field.waterNear(x, z, inside);
        if (!water) continue;
        const kind = water.still ? lake : river;
        if (kind === null || nearBoat(floaters, x, z)) continue;
        // Lilies float. Only plants on still banks need the drawn ground height.
        const ground = water.still && kind !== PLANT_KIND.lilies ? groundAt(x, z) : NaN;
        const dry = ground === ground ? ground : water.level + 0.06;
        const y =
          kind === PLANT_KIND.lilies
            ? water.level + 0.035
            : Math.max(dry, water.level - 0.3) - 0.04;
        floats.push(x, y, z);
        bytes.push(
          kind,
          Math.round(SIZE_ONE * sizeOf(kind, hash(seedX, seedZ, i * 5 + 3))),
          Math.floor(256 * hash(seedX, seedZ, i * 5 + 4)),
          Math.floor(256 * hash(seedX, seedZ, i * 5 + 6)),
        );
      }
    }
  const count = floats.length / 3;
  const buffer = new ArrayBuffer(count * PLANT_WORDS * 4);
  const words = new Float32Array(buffer);
  const small = new Uint8Array(buffer);
  for (let i = 0; i < count; i++) {
    const at = i * PLANT_WORDS;
    words[at] = floats[i * 3]!;
    words[at + 1] = floats[i * 3 + 1]!;
    words[at + 2] = floats[i * 3 + 2]!;
    for (let b = 0; b < 4; b++) small[at * 4 + 12 + b] = bytes[i * 4 + b]!;
  }
  return buffer;
}
