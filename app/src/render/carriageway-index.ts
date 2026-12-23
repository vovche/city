import { isOnCarriageway, type CarriagewaySegment } from './pedestrian-surface';

const CELL_M = 128;
const MAX_CELLS_PER_SEGMENT = 256;
const cell = (m: number): number => Math.floor(m / CELL_M);

/** Zero-clearance broad phase for one static sidewalk network. */
export function buildCarriagewayIndex(roads: readonly CarriagewaySegment[]) {
  const columns = new Map<number, Map<number, CarriagewaySegment[]>>();
  const overflow: CarriagewaySegment[] = [];
  for (const road of roads) {
    // Match the inclusive bounds in isOnCarriageway, including both end caps.
    const { ax, az, bx, bz, halfWidth } = road;
    const x0 = cell(Math.min(ax, bx) - halfWidth);
    const x1 = cell(Math.max(ax, bx) + halfWidth);
    const z0 = cell(Math.min(az, bz) - halfWidth);
    const z1 = cell(Math.max(az, bz) + halfWidth);
    if (
      ![x0, x1, z0, z1].every(Number.isSafeInteger) ||
      (x1 - x0 + 1) * (z1 - z0 + 1) > MAX_CELLS_PER_SEGMENT
    ) {
      overflow.push(road);
      continue;
    }
    for (let x = x0; x <= x1; x++) {
      let column = columns.get(x);
      if (!column) columns.set(x, (column = new Map()));
      for (let z = z0; z <= z1; z++) {
        let bucket = column.get(z);
        if (!bucket) column.set(z, (bucket = []));
        bucket.push(road);
      }
    }
  }

  return (x: number, z: number): boolean => {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return isOnCarriageway(roads, x, z);
    const local = columns.get(cell(x))?.get(cell(z));
    return (
      (!!local && isOnCarriageway(local, x, z)) ||
      (overflow.length > 0 && isOnCarriageway(overflow, x, z))
    );
  };
}
