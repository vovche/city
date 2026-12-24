// Heights of the ground on a square grid. Pure and without imports, so that workers can use it.

export interface TerrainGrid {
  x0: number;
  z0: number;
  cell: number;
  n: number;
  heights: number[][];
}

/** Bilinear terrain height, clamped to the grid; a malformed grid reads as 0. */
export function terrainHeight(terrain: TerrainGrid, x: number, z: number): number {
  const gx = (x - terrain.x0) / terrain.cell;
  const gz = (z - terrain.z0) / terrain.cell;
  const ix = Math.min(Math.max(Math.floor(gx), 0), terrain.n - 1);
  const iz = Math.min(Math.max(Math.floor(gz), 0), terrain.n - 1);
  const fx = Math.min(Math.max(gx - ix, 0), 1);
  const fz = Math.min(Math.max(gz - iz, 0), 1);
  const row0 = terrain.heights[iz]!;
  const row1 = terrain.heights[iz + 1]!;
  const h =
    (row0[ix]! * (1 - fx) + row0[ix + 1]! * fx) * (1 - fz) +
    (row1[ix]! * (1 - fx) + row1[ix + 1]! * fx) * fz;
  return Number.isFinite(h) ? h : 0;
}
