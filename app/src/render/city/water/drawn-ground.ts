// What the ground looks like under and beside the water, from the tiles that are drawn. Pure.
import type { TileHeights } from './water-parts';

/** Heights of the drawn ground, tile by tile; NaN where no tile has any. */
export interface GroundHeights {
  /** False when it already knows the tile as well: the detailed version wins over the far one. */
  set(id: string, heights: TileHeights, exact: boolean): boolean;
  at(x: number, z: number): number;
}

export function createGroundHeights(): GroundHeights {
  const tiles = new Map<string, TileHeights>();
  const known = new Set<string>();
  return {
    set(id, heights, exact) {
      if (known.has(id) || (tiles.has(id) && !exact)) return false;
      if (exact) known.add(id);
      tiles.set(id, heights);
      return true;
    },
    at(x, z) {
      for (const { x0, z0, stepM, side, data } of tiles.values()) {
        const [u, v] = [(x - x0) / stepM, (z - z0) / stepM];
        if (u < 0 || v < 0 || u > side - 1 || v > side - 1) continue;
        const ix = Math.min(Math.floor(u), side - 2);
        const iz = Math.min(Math.floor(v), side - 2);
        const [fx, fz] = [u - ix, v - iz];
        const o = iz * side + ix;
        const height =
          (data[o]! * (1 - fx) + data[o + 1]! * fx) * (1 - fz) +
          (data[o + side]! * (1 - fx) + data[o + side + 1]! * fx) * fz;
        if (height === height) return height;
      }
      return NaN;
    },
  };
}
