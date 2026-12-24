// Terrain heights of `drive.json` for traffic. Pure; no Babylon.

/** The `terrain` block of `drive.json`: a regular DEM grid with n cells and n + 1 samples. */
export interface TrafficTerrain {
  x0: number;
  z0: number;
  cell: number;
  n: number;
  heights: number[][];
}

/** Bilinear DEM height, clamped to the grid; a malformed grid reads as 0. */
export function terrainHeightAt(terrain: TrafficTerrain, x: number, z: number): number {
  const gx = (x - terrain.x0) / terrain.cell;
  const gz = (z - terrain.z0) / terrain.cell;
  const ix = Math.min(Math.max(Math.floor(gx), 0), terrain.n - 1);
  const iz = Math.min(Math.max(Math.floor(gz), 0), terrain.n - 1);
  const fx = Math.min(Math.max(gx - ix, 0), 1);
  const fz = Math.min(Math.max(gz - iz, 0), 1);
  const row0 = terrain.heights[iz];
  const row1 = terrain.heights[iz + 1];
  if (!row0 || !row1) return 0;
  const h00 = row0[ix];
  const h01 = row0[ix + 1];
  const h10 = row1[ix];
  const h11 = row1[ix + 1];
  if (h00 === undefined || h01 === undefined || h10 === undefined || h11 === undefined) return 0;
  const height = (h00 * (1 - fx) + h01 * fx) * (1 - fz) + (h10 * (1 - fx) + h11 * fx) * fz;
  return Number.isFinite(height) ? height : 0;
}

/** DEM height on the city grid inside its bounds, or the outer-region grid beyond it. */
export function surfaceHeightAt(
  terrain: TrafficTerrain,
  regionTerrain: TrafficTerrain | undefined,
  x: number,
  z: number,
): number {
  if (regionTerrain) {
    const maxX = terrain.x0 + terrain.n * terrain.cell;
    const maxZ = terrain.z0 + terrain.n * terrain.cell;
    const inside = x >= terrain.x0 && x <= maxX && z >= terrain.z0 && z <= maxZ;
    if (!inside) return terrainHeightAt(regionTerrain, x, z);
  }
  return terrainHeightAt(terrain, x, z);
}
