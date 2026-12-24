// Triangles seen from above as runs of cells, row by row. Pure, runs in the worker.
import type { GroundSoup } from '../city/ground-grid';

export interface CellGrid {
  x0: number;
  z0: number;
  /** Side of a cell, m, and cells per side. */
  cellM: number;
  side: number;
}

/**
 * `from`..`to` are the cells of row `iz` whose middles lie inside a triangle; `height` belongs to
 * the first of them and grows by `slope` per cell.
 */
export type VisitRow = (
  iz: number,
  from: number,
  to: number,
  height: number,
  slope: number,
) => void;

/** `wanted` may refuse a triangle by the corner numbers of its three positions. */
export function eachRow(
  { positions: p, indices }: GroundSoup,
  { x0, z0, cellM, side }: CellGrid,
  visit: VisitRow,
  wanted?: (a: number, b: number, c: number) => boolean,
): void {
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const a = indices[t]! * 3;
    const b = indices[t + 1]! * 3;
    const c = indices[t + 2]! * 3;
    if (wanted && !wanted(a, b, c)) continue;
    // In cells, counted from the middle of the first one.
    const ax = (p[a]! - x0) / cellM - 0.5;
    const az = (p[a + 2]! - z0) / cellM - 0.5;
    const bx = (p[b]! - x0) / cellM - 0.5 - ax;
    const bz = (p[b + 2]! - z0) / cellM - 0.5 - az;
    const cx = (p[c]! - x0) / cellM - 0.5 - ax;
    const cz = (p[c + 2]! - z0) / cellM - 0.5 - az;
    const det = bx * cz - cx * bz;
    if (Math.abs(det) < 1e-9) continue;
    const up = (p[b + 1]! - p[a + 1]!) / det;
    const across = (p[c + 1]! - p[a + 1]!) / det;
    const slope = up * cz - across * bz;
    const slopeZ = across * bx - up * cx;
    const minZ = Math.max(0, Math.ceil(az + Math.min(0, bz, cz)));
    const maxZ = Math.min(side - 1, Math.floor(az + Math.max(0, bz, cz)));
    // u, v and 1 - u - v grow along x by these steps; each must stay at or above zero.
    const stepU = cz / det;
    const stepV = -bz / det;
    const stepW = (bz - cz) / det;
    for (let iz = minZ; iz <= maxZ; iz++) {
      const z = iz - az;
      let low = Math.min(0, bx, cx);
      let high = Math.max(0, bx, cx);
      let empty = false;
      for (let k = 0; k < 3; k++) {
        const step = k === 0 ? stepU : k === 1 ? stepV : stepW;
        const start =
          (k === 0 ? (-z * cx) / det : k === 1 ? (z * bx) / det : 1 - (z * (bx - cx)) / det) + 1e-6;
        if (Math.abs(step) < 1e-12) empty ||= start < 0;
        else if (step > 0) low = Math.max(low, -start / step);
        else high = Math.min(high, -start / step);
      }
      if (empty) continue;
      const from = Math.max(0, Math.ceil(ax + low));
      const to = Math.min(side - 1, Math.floor(ax + high));
      if (to >= from) visit(iz, from, to, p[a + 1]! + slope * (from - ax) + slopeZ * z, slope);
    }
  }
}
