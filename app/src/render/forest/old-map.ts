// What `drive.json` says about a place where a plant may stand: ground, roads, blocks. Pure.
import type { TerrainGrid } from '../../drive/terrain-grid';

export interface DriveMap {
  terrain: TerrainGrid;
  regionTerrain?: TerrainGrid;
  buildings: number[][];
  roads: [string, number[][]][];
}

/** Buildings larger than this are blocks of flats, m2, and their yards reach this far, m. */
const BLOCK_M2 = 300;
const BLOCK_YARD_M = 16;
/** Middle of a road to the first tree, m. */
const ROAD_CLEAR_M = 7;
const GRID_M = 32;

/** Height on the triangles the ground is drawn with: cells are split from (0, 0) to (1, 1). */
export function groundOn(grid: TerrainGrid, x: number, z: number): number {
  const u = Math.min(Math.max((x - grid.x0) / grid.cell, 0), grid.n);
  const v = Math.min(Math.max((z - grid.z0) / grid.cell, 0), grid.n);
  const i = Math.min(Math.floor(u), grid.n - 1);
  const j = Math.min(Math.floor(v), grid.n - 1);
  const [f, g] = [u - i, v - j];
  const near = grid.heights[j]!;
  const far = grid.heights[j + 1]!;
  const [a, b, c, d] = [near[i]!, near[i + 1]!, far[i]!, far[i + 1]!];
  return g <= f ? a + f * (b - a) + g * (d - b) : a + g * (c - a) + f * (d - c);
}

export function groundReader({ terrain, regionTerrain }: DriveMap) {
  // The town, whose ground has the finer grid, lies round the origin.
  const half = -terrain.x0;
  return (x: number, z: number): number => {
    const inTown = Math.max(Math.abs(x), Math.abs(z)) <= half;
    return groundOn(inTown || !regionTerrain ? terrain : regionTerrain, x, z);
  };
}

// Keep the original cell numbers, x * 65536 + z. Each occupied tile stores
// 32 rows of 32 cells, so a stretch along z can be marked with one word.
const STRIDE = 65536;
const SIDE = 32;
const tileOf = (cell: number) =>
  Math.floor(cell / (STRIDE * SIDE)) * (STRIDE / SIDE) + Math.floor((cell & (STRIDE - 1)) / SIDE);
const rowOf = (cell: number) => Math.floor(cell / STRIDE) & (SIDE - 1);

class Marks {
  private readonly tiles = new Map<number, Uint32Array>();
  constructor(private readonly size: number) {}

  private stamp(x: number, reach: number, word: number, mask: number): void {
    let last = NaN;
    let tile: Uint32Array | undefined;
    for (let dx = -reach; dx <= reach; dx += this.size) {
      const cell = Math.round((x + dx) / this.size) * STRIDE + word * SIDE;
      const key = tileOf(cell);
      if (key !== last) {
        last = key;
        tile = this.tiles.get(key);
        if (!tile) this.tiles.set(key, (tile = new Uint32Array(SIDE)));
      }
      tile![rowOf(cell)]! |= mask;
    }
  }

  line(ax: number, az: number, bx: number, bz: number, reach: number): void {
    const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / this.size) + 1;
    for (let s = 0; s <= steps; s++) {
      const x = ax + ((bx - ax) * s) / steps;
      const z = az + ((bz - az) * s) / steps;
      // Round each offset independently, including samples exactly halfway between cells.
      let word = 0;
      let mask = 0;
      for (let dz = -reach; dz <= reach; dz += this.size) {
        const iz = Math.round((z + dz) / this.size);
        const next = Math.floor(iz / SIDE);
        if (next !== word) {
          if (mask) this.stamp(x, reach, word, mask);
          word = next;
          mask = 0;
        }
        mask |= 1 << (iz & (SIDE - 1));
      }
      this.stamp(x, reach, word, mask);
    }
  }

  has = (x: number, z: number): boolean => {
    const cell = Math.round(x / this.size) * STRIDE + Math.round(z / this.size);
    const tile = this.tiles.get(tileOf(cell));
    return !!(tile && tile[rowOf(cell)]! & (1 << (cell & (SIDE - 1))));
  };
}

export function roadMarks({ roads }: DriveMap): (x: number, z: number) => boolean {
  const marks = new Marks(4);
  for (const [, points] of roads)
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1]!, points[i]!];
      marks.line(a[0]!, a[1]!, b[0]!, b[1]!, ROAD_CLEAR_M);
    }
  return marks.has;
}

/** Reach of a street and of a house over the trees that somebody looks after, m. */
const STREET_TREES_M = 14;
const YARD_TREES_M = 28;

/** True where the town or the people of a house look after the trees. */
export function tendedPlaces({ roads, buildings }: DriveMap): (x: number, z: number) => boolean {
  const marks = new Marks(8);
  for (const [, points] of roads)
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1]!, points[i]!];
      marks.line(a[0]!, a[1]!, b[0]!, b[1]!, STREET_TREES_M);
    }
  for (const b of buildings)
    if (b.length >= 8) marks.line(b[0]!, b[1]!, b[4]!, b[5]!, YARD_TREES_M);
  return marks.has;
}

/** True in the yard of a block of flats. */
export function blockYards({ buildings }: DriveMap): (x: number, z: number) => boolean {
  const near = new Map<number, number[][]>();
  const key = (i: number, j: number): number => i * 65536 + j;
  for (const b of buildings) {
    if (b.length < 8) continue;
    const width = Math.hypot(b[2]! - b[0]!, b[3]! - b[1]!);
    if (width * Math.hypot(b[6]! - b[0]!, b[7]! - b[1]!) < BLOCK_M2) continue;
    const xs = [b[0]!, b[2]!, b[4]!, b[6]!];
    const zs = [b[1]!, b[3]!, b[5]!, b[7]!];
    const box = [
      Math.min(...xs) - BLOCK_YARD_M,
      Math.min(...zs) - BLOCK_YARD_M,
      Math.max(...xs) + BLOCK_YARD_M,
      Math.max(...zs) + BLOCK_YARD_M,
    ];
    for (let i = Math.floor(box[0]! / GRID_M); i <= Math.floor(box[2]! / GRID_M); i++)
      for (let j = Math.floor(box[1]! / GRID_M); j <= Math.floor(box[3]! / GRID_M); j++) {
        const list = near.get(key(i, j));
        if (list) list.push(box);
        else near.set(key(i, j), [box]);
      }
  }
  return (x, z) =>
    (near.get(key(Math.floor(x / GRID_M), Math.floor(z / GRID_M))) ?? []).some(
      ([x0, z0, x1, z1]) => x > x0! && x < x1! && z > z0! && z < z1!,
    );
}
