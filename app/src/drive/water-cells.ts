// Neighbouring probes often ask about the same 32 m water cell. Cache the tiles
// that can answer, in insertion order. Each probe still tests the exact triangles.
import { WATER_CELL_M, type PreparedSurface } from './surface-arrays';
import { surfaceKey, surfaceRow } from './surface-grid';

const SLOTS = 256;
/** An odd stride spreads consecutive columns over every slot as the shore map is drawn. */
const COLUMN_STRIDE = 17;

export function createWaterCells<T>(
  tiles: ReadonlyMap<string, T>,
  surface: (tile: T) => PreparedSurface,
) {
  // A moving body usually stays in one cell. Other bodies and shore raster rows
  // revisit nearby cells, so keep a bounded set behind that last lookup.
  let lastX = NaN,
    lastZ = NaN,
    last: T[] = [];
  const cacheKeys = new Float64Array(SLOTS).fill(NaN);
  const slots: T[][] = [];

  function gather(slot: number, key: number): T[] {
    const here = (slots[slot] ??= []);
    here.length = 0;
    for (const tile of tiles.values()) {
      const { keys, overflow } = surface(tile);
      // Water accepts a small margin past triangle edges. Testing the exact
      // grid row preserves it, even when the probe lies beyond the tile bounds.
      if (overflow.length || surfaceRow(keys, key) >= 0) here.push(tile);
    }
    cacheKeys[slot] = key;
    return here;
  }

  return {
    clear() {
      lastX = lastZ = NaN;
      last.length = 0;
      cacheKeys.fill(NaN);
      slots.length = 0;
    },
    /** Borrowed until the next probe. */
    at(x: number, z: number): readonly T[] {
      const ix = Math.floor(x / WATER_CELL_M);
      const iz = Math.floor(z / WATER_CELL_M);
      if (lastX === ix && lastZ === iz) return last;
      const key = surfaceKey(ix, iz);
      const slot = (ix * COLUMN_STRIDE + iz) & (SLOTS - 1);
      last = cacheKeys[slot] === key ? slots[slot]! : gather(slot, key);
      lastX = ix;
      lastZ = iz;
      return last;
    },
  };
}
