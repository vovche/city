// Where grass, weeds and bushes may grow in a tile: for every square metre the kind of ground, its
// height as drawn, how far it is to the edge of the green and to the next wall or fence. Pure, runs
// in the worker.
import type { GroundSoup } from '../city/ground-grid';
import { GROUND_KIND, groundKindOf, type GroundKind } from '../city/ground-kinds';
import { bucketOf, groundLevel, isBakedCar, isBakedReed } from '../city/page-classify';
import { BUCKET } from '../city/page-format';
import { eachRow, type CellGrid } from './triangle-rows';

export interface SurveyPart extends GroundSoup {
  material: string;
}

/** Cells per side of a tile: 1 m in the town, 2 m in the region around it. */
export const SURVEY_CELLS = 920;
/** Edges are measured on a grid this many times finer. */
const FINE = 2;
/** Heights are stored in centimetres above this level, m. */
export const HEIGHT_FROM_M = -100;
/** Distances are stored in steps of this many metres, 0..15. */
export const DISTANCE_STEP_M = 0.25;
/** The edge distance starts below zero: how deep in the bare ground, m. */
export const EDGE_FROM_M = -1;
/** Bit beside the kind: the next wall is a fence, not a house. */
export const FENCE_BIT = 16;
/** Above it, three bits: how wild the green is, 0 = mown beside houses, 7 = nobody comes here. */
export const WILD_SHIFT = 5;
export const WILDEST = 7;

/**
 * One 32-bit word per cell, low byte first: height in centimetres (two bytes), kind with
 * `FENCE_BIT` and wildness, edge distance and wall distance (four bits each).
 */
export interface GroundSurvey {
  x0: number;
  z0: number;
  cellM: number;
  data: Uint32Array;
}

const GROWING: ReadonlySet<GroundKind> = new Set([
  GROUND_KIND.terrain,
  GROUND_KIND.lawn,
  GROUND_KIND.meadow,
  GROUND_KIND.forest,
  GROUND_KIND.field,
  GROUND_KIND.bank,
]);
export const grows = (kind: number): boolean => GROWING.has(kind as GroundKind);
/** Ground that people walk or drive on, with single weeds in its cracks. */
const CRACKED: ReadonlySet<GroundKind> = new Set([
  GROUND_KIND.path,
  GROUND_KIND.track,
  GROUND_KIND.paving,
]);
/** Whether plants of any sort may stand on a kind of ground. */
export const sprouts = (kind: number): boolean => grows(kind) || CRACKED.has(kind as GroundKind);

/** Largest value of a distance field; 3 steps lead to a side neighbour, 4 to a corner. */
const FAR = 26;
/** A wall starts lower than this above the ground and ends higher than that, m. */
const WALL_FOOT_M = 0.6;
const WALL_TOP_M = 0.45;
/** What lies higher above the ground than this is a roof: nothing grows under it, m. */
const ROOF_M = 0.9;
/** The survey knows the ground to about this height, m. */
const SUNK_M = 0.05;
const FENCE = /fence|gate_/;
const TERRAIN = /^(terrain|ground_)/;
const HOUSE_MARK = 1;
const FENCE_MARK = 2;

/**
 * Lets small distances of a field run over to their neighbours, in one sweep down and one up. The
 * outermost ring of cells keeps its value, so that no neighbour is ever missing.
 */
function spread(field: Uint8Array, side: number): void {
  for (let iz = 1; iz < side - 1; iz++) {
    const row = iz * side;
    let last = field[row]!;
    for (let i = row + 1, end = row + side - 1; i < end; i++) {
      let best = field[i]!;
      if (last + 3 < best) best = last + 3;
      const a = field[i - side]! + 3;
      if (a < best) best = a;
      const b = field[i - side - 1]! + 4;
      if (b < best) best = b;
      const c = field[i - side + 1]! + 4;
      if (c < best) best = c;
      field[i] = last = best;
    }
  }
  for (let iz = side - 2; iz > 0; iz--) {
    const row = iz * side;
    let last = field[row + side - 1]!;
    for (let i = row + side - 2; i > row; i--) {
      let best = field[i]!;
      if (last + 3 < best) best = last + 3;
      const a = field[i + side]! + 3;
      if (a < best) best = a;
      const b = field[i + side + 1]! + 4;
      if (b < best) best = b;
      const c = field[i + side - 1]! + 4;
      if (c < best) best = c;
      field[i] = last = best;
    }
  }
}

/** Distances to the next cell of the other sort: half a cell beside the border. */
function edgesOf(sorts: Uint8Array, side: number): Uint8Array {
  const field = new Uint8Array(sorts.length).fill(FAR);
  for (let iz = 0; iz < side - 1; iz++) {
    const row = iz * side;
    for (let i = row, end = row + side - 1; i < end; i++) {
      const sort = sorts[i]!;
      if (sorts[i + 1] !== sort) field[i] = field[i + 1] = 1;
      if (sorts[i + side] !== sort) field[i] = field[i + side] = 1;
    }
  }
  spread(field, side);
  return field;
}

/** Marks the cells under the lower edge of standing triangles. */
function drawWalls(
  { positions: p, indices, material }: SurveyPart,
  grid: CellGrid,
  heightAt: (x: number, z: number) => number,
  marks: Uint8Array,
): void {
  const mark = FENCE.test(material) ? FENCE_MARK : HOUSE_MARK;
  const { x0, z0, cellM, side } = grid;
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const a = indices[t]! * 3;
    const b = indices[t + 1]! * 3;
    const c = indices[t + 2]! * 3;
    const ux = p[b]! - p[a]!;
    const uy = p[b + 1]! - p[a + 1]!;
    const uz = p[b + 2]! - p[a + 2]!;
    const vx = p[c]! - p[a]!;
    const vy = p[c + 1]! - p[a + 1]!;
    const vz = p[c + 2]! - p[a + 2]!;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    if (Math.abs(ny) > 0.3 * Math.hypot(nx, ny, nz)) continue;
    const ground = heightAt((p[a]! + p[b]! + p[c]!) / 3, (p[a + 2]! + p[b + 2]! + p[c + 2]!) / 3);
    if (Math.min(p[a + 1]!, p[b + 1]!, p[c + 1]!) > ground + WALL_FOOT_M) continue;
    if (!(Math.max(p[a + 1]!, p[b + 1]!, p[c + 1]!) > ground + WALL_TOP_M)) continue;
    // The longest side of the triangle seen from above.
    const ab = Math.hypot(ux, uz);
    const ac = Math.hypot(vx, vz);
    const bc = Math.hypot(vx - ux, vz - uz);
    const from = bc > ab && bc > ac ? b : a;
    const to = ab >= ac && ab >= bc ? b : c;
    const steps = Math.ceil((Math.max(ab, ac, bc) / cellM) * 1.5) + 1;
    for (let s = 0; s <= steps; s++) {
      const ix = Math.floor((p[from]! + ((p[to]! - p[from]!) * s) / steps - x0) / cellM);
      const iz = Math.floor(
        (p[from + 2]! + ((p[to + 2]! - p[from + 2]!) * s) / steps - z0) / cellM,
      );
      if (ix >= 0 && iz >= 0 && ix < side && iz < side) marks[iz * side + ix] = mark;
    }
  }
}

/** The cells of the coarse grid that have a fence within two of them. */
function nearFences(walls: Uint8Array, side: number): Uint8Array {
  const near = new Uint8Array(side * side);
  for (let i = 0; i < walls.length; i++) {
    if (walls[i] !== FENCE_MARK) continue;
    const iz = Math.floor(i / (side * FINE)) >> 1;
    const ix = (i % (side * FINE)) >> 1;
    for (let z = Math.max(0, iz - 2); z <= Math.min(side - 1, iz + 2); z++)
      near.fill(1, z * side + Math.max(0, ix - 2), z * side + Math.min(side - 1, ix + 2) + 1);
  }
  return near;
}

/** Side of the squares wildness is counted in, cells. */
const PLOT = 8;
/** Grass is mown this far from houses and streets, and wild from there on, m. */
const MOWN_M = 9;
const WILD_M = 38;

/** How far away houses, fences and streets are, from the squares that have one. */
function wildness(
  kinds: Uint8Array,
  walls: Uint8Array,
  side: number,
  cellM: number,
): (ix: number, iz: number, kind: number) => number {
  const plots = Math.ceil(side / PLOT);
  const far = new Uint8Array(plots * plots).fill(120);
  const fine = side * FINE;
  for (let iz = 0; iz < fine; iz += FINE)
    for (let ix = 0; ix < fine; ix += FINE) {
      const i = iz * fine + ix;
      if (!walls[i] && kinds[i] !== GROUND_KIND.asphalt && kinds[i] !== GROUND_KIND.paving)
        continue;
      far[Math.floor(iz / FINE / PLOT) * plots + Math.floor(ix / FINE / PLOT)] = 0;
    }
  spread(far, plots);
  const stepM = (PLOT * cellM) / 3;
  return (ix, iz, kind) => {
    if (kind === GROUND_KIND.meadow) return WILDEST;
    // Between the middles of four squares, so that no square shows.
    const x = Math.min(plots - 1.001, Math.max(0, (ix + 0.5) / PLOT - 0.5));
    const z = Math.min(plots - 1.001, Math.max(0, (iz + 0.5) / PLOT - 0.5));
    const at = Math.floor(z) * plots + Math.floor(x);
    const [fx, fz] = [x % 1, z % 1];
    const metres =
      stepM *
      ((1 - fz) * ((1 - fx) * far[at]! + fx * far[at + 1]!) +
        fz * ((1 - fx) * far[at + plots]! + fx * far[at + plots + 1]!));
    const share = (metres - MOWN_M) / (WILD_M - MOWN_M);
    return Math.round(WILDEST * Math.min(1, Math.max(0, share)));
  };
}

export function surveyGround(
  parts: Iterable<SurveyPart>,
  [x0, z0, x1]: readonly [number, number, number, number],
): GroundSurvey {
  const cellM = (x1 - x0) / SURVEY_CELLS;
  const grid: CellGrid = { x0, z0, cellM, side: SURVEY_CELLS };
  const fine: CellGrid = { x0, z0, cellM: cellM / FINE, side: SURVEY_CELLS * FINE };
  const all = [...parts].filter(({ material }) => !isBakedCar(material) && !isBakedReed(material));
  const bucket = new Map(all.map(({ material }) => [material, bucketOf(material)]));
  const lying = all
    .filter(({ material }) => bucket.get(material) === BUCKET.ground)
    .map(part => ({ part, level: groundLevel(part.material) }))
    // Of two layers at one level the green areas lie on top of the terrain.
    .sort(
      (a, b) =>
        a.level - b.level ||
        Number(TERRAIN.test(b.part.material)) - Number(TERRAIN.test(a.part.material)),
    );

  const kinds = new Uint8Array(fine.side ** 2);
  const heights = new Float32Array(grid.side ** 2).fill(NaN);
  for (const { part } of lying) {
    const kind = groundKindOf(part.material);
    eachRow(part, fine, (iz, from, to) => {
      kinds.fill(kind, iz * fine.side + from, iz * fine.side + to + 1);
    });
    eachRow(part, grid, (iz, from, to, height, slope) => {
      for (let ix = from, at = iz * grid.side + from; ix <= to; ix++, at++, height += slope)
        heights[at] = height;
    });
  }
  const heightAt = (x: number, z: number): number => {
    const ix = Math.min(grid.side - 1, Math.max(0, Math.floor((x - x0) / cellM)));
    const iz = Math.min(grid.side - 1, Math.max(0, Math.floor((z - z0) / cellM)));
    return heights[iz * grid.side + ix]!;
  };

  // 1 where something grows.
  const green = new Uint8Array(kinds.length);
  for (let i = 0; i < kinds.length; i++) green[i] = Number(grows(kinds[i]!));
  const roofs = new Uint8Array(kinds.length);
  const walls = new Uint8Array(kinds.length);
  const above = (part: SurveyPart, least: number, visit: (at: number) => void): void =>
    eachRow(part, fine, (iz, from, to, height, slope) => {
      const row = (iz >> 1) * grid.side;
      for (let ix = from; ix <= to; ix++, height += slope)
        if (!(height < heights[row + (ix >> 1)]! + least)) visit(iz * fine.side + ix);
    });
  // Slabs, beds and steps on the lawn: too low for a roof, and nothing grows through them.
  const lyingOn = (part: SurveyPart): void =>
    eachRow(part, fine, (iz, from, to, height, slope) => {
      const row = (iz >> 1) * grid.side;
      for (let ix = from; ix <= to; ix++, height += slope) {
        const over = height - heights[row + (ix >> 1)]!;
        if (over > -SUNK_M && over < ROOF_M) green[iz * fine.side + ix] = 0;
      }
    });
  for (const part of all) {
    const sort = bucket.get(part.material);
    if (sort === BUCKET.water) above(part, -0.05, at => void (green[at] = 0));
    if (sort === BUCKET.solid) {
      above(part, ROOF_M, at => void (roofs[at] = 1));
      if (!FENCE.test(part.material)) lyingOn(part);
    }
    if (sort !== BUCKET.water && sort !== BUCKET.ground) drawWalls(part, fine, heightAt, walls);
  }
  // Eaves reach out over the foot of the wall, where weeds do grow: only the inside is bare.
  for (let i = fine.side; i < roofs.length - fine.side; i++)
    if (roofs[i] && roofs[i - 1] && roofs[i + 1] && roofs[i - fine.side] && roofs[i + fine.side])
      green[i] = 0;

  const edges = edgesOf(green, fine.side);
  const toWall = new Uint8Array(kinds.length);
  for (let i = 0; i < toWall.length; i++) toWall[i] = walls[i] ? 0 : FAR;
  spread(toWall, fine.side);

  const fences = nearFences(walls, grid.side);
  const wild = wildness(kinds, walls, grid.side, cellM);
  const data = new Uint32Array(grid.side ** 2);
  const stepOf = (metres: number): number =>
    Math.max(0, Math.min(15, Math.round(metres / DISTANCE_STEP_M)));
  const unitM = fine.cellM / 3;
  for (let iz = 0; iz < grid.side; iz++)
    for (let ix = 0; ix < grid.side; ix++) {
      const at = iz * grid.side + ix;
      const height = heights[at]!;
      if (!(height === height)) continue;
      const first = iz * FINE * fine.side + ix * FINE;
      let edge = 0;
      let wall = 0;
      let kind = 0;
      let fence = 0;
      for (let k = 0; k < 4; k++) {
        const i = first + (k & 1) + (k >> 1) * fine.side;
        edge += green[i] ? edges[i]! : -edges[i]!;
        wall += toWall[i]!;
        if (green[i] || !kind) kind = kinds[i]!;
      }
      edge = (edge * unitM) / 4;
      wall = (wall * unitM) / 4;
      // The bare rim takes the kind of the green beside it, so that both ends of a cell agree.
      if (!grows(kind) && edge > -cellM * 1.5)
        for (let dz = -1; dz <= 1; dz++)
          for (let dx = -1; dx <= 1; dx++) {
            const i = first + dx * FINE + dz * FINE * fine.side;
            if (green[i]) kind = kinds[i]!;
          }
      if (wall < 2.5 && fences[at]) fence = FENCE_BIT;
      const centimetres = Math.max(0, Math.min(65535, Math.round((height - HEIGHT_FROM_M) * 100)));
      data[at] =
        (centimetres |
          ((kind | fence | (wild(ix, iz, kind) << WILD_SHIFT)) << 16) |
          (stepOf(edge - EDGE_FROM_M) << 24) |
          (stepOf(wall) << 28)) >>>
        0;
    }
  return { x0, z0, cellM, data };
}
