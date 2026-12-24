// Every plant of the map in typed arrays, sorted by cells of 64 m. Pure, no GL and no Babylon.
import { OLD_HEIGHT_M, OLD_SPECIES, SPECIES, type Species } from './species';

/** Side of a cell, m. */
export const CELL_M = 64;

/** Width of a crown by width class; class 3 is a pollarded tree. */
export const WIDTHS = [0.75, 1, 1.25, 0.8] as const;
/** Bits of `look`: 0-1 width class, 2 dry or autumn leaves, 3 tended. */
export const LOOK_WIDTH = 3;
export const LOOK_DRY = 4;
/** The town looks after the tree: it stands at a street or in a yard. Not in the files. */
export const LOOK_TENDED = 8;
/** The width class of pollarded trees. */
export const PRUNED = 3;

/** Steps of `shade`, m, and how far below the foot of the tree it starts, m. */
export const SHADE_STEP_M = 0.25;

export interface Plants {
  readonly count: number;
  /** First cell and cells per side. */
  readonly x0: number;
  readonly z0: number;
  readonly side: number;
  /** Row by row, z outside; plants of cell c are cells[c] up to cells[c + 1]. */
  readonly cells: Uint32Array;
  readonly x: Float32Array;
  /** Height of the ground at the foot. */
  readonly y: Float32Array;
  readonly z: Float32Array;
  readonly height: Float32Array;
  readonly species: Uint8Array;
  readonly look: Uint8Array;
  /** 0..255: turn, variant and tone of the plant, from its place. */
  readonly seed: Uint8Array;
  /** Height above the foot up to which the trees around keep the sun off, SHADE_STEP_M. */
  readonly shade: Uint8Array;
  /** How much sky the trees around leave over the crown, 0..255. */
  readonly open: Uint8Array;
}

/** One plant before the sorting. */
export interface PlantRow {
  x: number;
  y: number;
  z: number;
  height: number;
  species: number;
  look: number;
}

/** A number 0..1 that belongs to a place. */
export function placeHash(x: number, z: number, salt: number): number {
  let h =
    Math.imul(Math.round(x * 8), 374761393) + Math.imul(Math.round(z * 8), 668265263) + salt * 7919;
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function sortPlants(rows: readonly PlantRow[]): Plants {
  let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { x, z } of rows) {
    x0 = Math.min(x0, x);
    z0 = Math.min(z0, z);
    x1 = Math.max(x1, x);
    z1 = Math.max(z1, z);
  }
  if (!rows.length) x0 = z0 = x1 = z1 = 0;
  x0 = Math.floor(x0 / CELL_M) * CELL_M;
  z0 = Math.floor(z0 / CELL_M) * CELL_M;
  const side = Math.floor(Math.max(x1 - x0, z1 - z0) / CELL_M) + 1;
  const cellOf = ({ x, z }: PlantRow): number =>
    Math.floor((z - z0) / CELL_M) * side + Math.floor((x - x0) / CELL_M);
  const cells = new Uint32Array(side * side + 1);
  for (const row of rows) cells[cellOf(row) + 1]!++;
  for (let c = 0; c < side * side; c++) cells[c + 1]! += cells[c]!;
  const next = cells.slice();
  const count = rows.length;
  const plants: Plants = {
    count,
    x0,
    z0,
    side,
    cells,
    x: new Float32Array(count),
    y: new Float32Array(count),
    z: new Float32Array(count),
    height: new Float32Array(count),
    species: new Uint8Array(count),
    look: new Uint8Array(count),
    seed: new Uint8Array(count),
    shade: new Uint8Array(count),
    open: new Uint8Array(count).fill(255),
  };
  for (const row of rows) {
    const i = next[cellOf(row)]!++;
    plants.x[i] = row.x;
    plants.y[i] = row.y;
    plants.z[i] = row.z;
    plants.height[i] = row.height;
    plants.species[i] = row.species < SPECIES.length ? row.species : 3;
    plants.look[i] = row.look;
    plants.seed[i] = placeHash(row.x, row.z, 1) * 256;
  }
  return plants;
}

/** Calls `visit` with the first and the last + 1 plant of every run of cells a box touches. */
export function forRunsInBox(
  plants: Plants,
  minX: number,
  minZ: number,
  maxX: number,
  maxZ: number,
  visit: (from: number, to: number) => void,
): void {
  const { x0, z0, side, cells } = plants;
  const c0 = Math.max(0, Math.floor((minX - x0) / CELL_M));
  const c1 = Math.min(side - 1, Math.floor((maxX - x0) / CELL_M));
  const r0 = Math.max(0, Math.floor((minZ - z0) / CELL_M));
  const r1 = Math.min(side - 1, Math.floor((maxZ - z0) / CELL_M));
  if (c1 < c0) return;
  for (let r = r0; r <= r1; r++) {
    const from = cells[r * side + c0]!;
    const to = cells[r * side + c1 + 1]!;
    if (to > from) visit(from, to);
  }
}

const OLD_NUMBER: Partial<Record<Species, number>> = Object.fromEntries(
  OLD_SPECIES.map((name, i) => [name, i]),
);

/**
 * Trees of a rectangle as rows of `trees.json` (x, y, z, scale, old species, yaw), for the
 * collision and the planners that know this shape.
 */
export function rowsInBox(
  plants: Plants,
  minX: number,
  minZ: number,
  maxX: number,
  maxZ: number,
  hidden?: ReadonlySet<number>,
): [number, number, number, number, number, number][] {
  const rows: [number, number, number, number, number, number][] = [];
  forRunsInBox(plants, minX, minZ, maxX, maxZ, (from, to) => {
    for (let i = from; i < to; i++) {
      const x = plants.x[i]!;
      const z = plants.z[i]!;
      if (x < minX || x > maxX || z < minZ || z > maxZ || hidden?.has(i)) continue;
      const old = OLD_NUMBER[SPECIES[plants.species[i]!]!] ?? 1;
      const scale = plants.height[i]! / OLD_HEIGHT_M[old]!;
      rows.push([x, plants.y[i]!, z, scale, old, turnOf(plants, i)]);
    }
  });
  return rows;
}

export const turnOf = (plants: Plants, i: number): number => (plants.seed[i]! / 256) * Math.PI * 2;
