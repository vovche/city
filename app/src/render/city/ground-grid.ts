// Height of the bare ground of one tile on a coarse grid, read from its own terrain triangles:
// how high above the ground every wall and pole stands. Pure, runs in the worker.

export interface GroundSoup {
  positions: Float32Array;
  indices: ArrayLike<number>;
}

/** Grid steps per tile side: 4 m in a city tile, 8 m in a region tile. */
const STEPS = 230;

/** Returns the height at (x, z), or NaN where the tile has no terrain. */
export function createGroundGrid(
  soups: Iterable<GroundSoup>,
  [x0, z0, x1, z1]: readonly [number, number, number, number],
): (x: number, z: number) => number {
  const side = STEPS + 1;
  const step = Math.max(x1 - x0, z1 - z0) / STEPS;
  const heights = new Float32Array(side * side).fill(NaN);
  for (const { positions: p, indices } of soups)
    for (let t = 0; t + 2 < indices.length; t += 3) {
      const a = indices[t]! * 3;
      const b = indices[t + 1]! * 3;
      const c = indices[t + 2]! * 3;
      const ax = (p[a]! - x0) / step;
      const az = (p[a + 2]! - z0) / step;
      const bx = (p[b]! - x0) / step - ax;
      const bz = (p[b + 2]! - z0) / step - az;
      const cx = (p[c]! - x0) / step - ax;
      const cz = (p[c + 2]! - z0) / step - az;
      const det = bx * cz - cx * bz;
      if (Math.abs(det) < 1e-9) continue;
      const minX = Math.max(0, Math.ceil(ax + Math.min(0, bx, cx)));
      const maxX = Math.min(STEPS, Math.floor(ax + Math.max(0, bx, cx)));
      const minZ = Math.max(0, Math.ceil(az + Math.min(0, bz, cz)));
      const maxZ = Math.min(STEPS, Math.floor(az + Math.max(0, bz, cz)));
      for (let iz = minZ; iz <= maxZ; iz++)
        for (let ix = minX; ix <= maxX; ix++) {
          const u = ((ix - ax) * cz - (iz - az) * cx) / det;
          const v = ((iz - az) * bx - (ix - ax) * bz) / det;
          if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
          heights[iz * side + ix] =
            p[a + 1]! + u * (p[b + 1]! - p[a + 1]!) + v * (p[c + 1]! - p[a + 1]!);
        }
    }
  return (x, z) => {
    const gx = Math.min(STEPS - 1e-3, Math.max(0, (x - x0) / step));
    const gz = Math.min(STEPS - 1e-3, Math.max(0, (z - z0) / step));
    const ix = Math.floor(gx);
    const iz = Math.floor(gz);
    const at = iz * side + ix;
    const fx = gx - ix;
    const fz = gz - iz;
    const h00 = heights[at]!;
    const h10 = heights[at + 1]!;
    const h01 = heights[at + side]!;
    const h11 = heights[at + side + 1]!;
    const height = (1 - fz) * ((1 - fx) * h00 + fx * h10) + fz * ((1 - fx) * h01 + fx * h11);
    if (height === height) return height;
    // At the rim of the terrain any corner is better than none.
    return h00 === h00 ? h00 : h10 === h10 ? h10 : h01 === h01 ? h01 : h11;
  };
}
