// Gets the water of a tile ready for its page: names its kinds and lets lakes reach their shores.
// Runs in the page worker, before the triangles are packed.
import { createGroundGrid } from '../ground-grid';
import type { SourcePart } from '../page-source';
import { growLakes } from './lake-shores';
import { markWater, waterKinds } from './water-kinds';

const MARGIN_M = 30;
/** Heights are kept for tiles of the town, which are this wide at most, m. */
const TOWN_TILE_M = 1000;

/** Height of the drawn ground of a tile on a square grid; NaN where it has none. */
export interface TileHeights {
  x0: number;
  z0: number;
  stepM: number;
  /** Nodes per side. */
  side: number;
  data: Float32Array;
}

const HEIGHT_NODES = 231;

export function tileHeights(
  ground: readonly SourcePart[],
  bounds: readonly [number, number, number, number],
): TileHeights | null {
  const [x0, z0, x1] = bounds;
  if (x1 - x0 > TOWN_TILE_M) return null;
  const at = createGroundGrid(ground, bounds);
  const stepM = (x1 - x0) / (HEIGHT_NODES - 1);
  const data = new Float32Array(HEIGHT_NODES * HEIGHT_NODES);
  for (let iz = 0, i = 0; iz < HEIGHT_NODES; iz++)
    for (let ix = 0; ix < HEIGHT_NODES; ix++) data[i++] = at(x0 + ix * stepM, z0 + iz * stepM);
  return { x0, z0, stepM, side: HEIGHT_NODES, data };
}

export function prepareWater(water: readonly SourcePart[], ground: readonly SourcePart[]): void {
  for (const part of water) {
    // Water of the region hangs on its hills: it has no level that could grow.
    if (part.material === 'region_water') {
      markWater(part, waterKinds(part));
      continue;
    }
    let kinds = waterKinds(part);
    const box = [Infinity, Infinity, -Infinity, -Infinity] as [number, number, number, number];
    for (let i = 0; i < part.positions.length; i += 3) {
      box[0] = Math.min(box[0], part.positions[i]! - MARGIN_M);
      box[1] = Math.min(box[1], part.positions[i + 2]! - MARGIN_M);
      box[2] = Math.max(box[2], part.positions[i]! + MARGIN_M);
      box[3] = Math.max(box[3], part.positions[i + 2]! + MARGIN_M);
    }
    const grown = growLakes(part, kinds, createGroundGrid(ground, box));
    if (grown) {
      part.positions = grown.positions;
      part.indices = grown.indices;
      part.uv = null;
      kinds = grown.kinds;
    }
    markWater(part, kinds);
  }
}
