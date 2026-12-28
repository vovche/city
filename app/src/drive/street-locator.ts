// Nearest named street lookup over drive.json's street polylines, shared by replays and the
// place name. The town map and both survey corridors have fixed street data.

export interface StreetLocator {
  nearest(x: number, z: number): string | null;
}

type Street = [name: string, points: number[][]];

export interface StreetSource {
  streets?: Street[];
  regionStreets?: Street[];
}

interface Segment {
  a: number[];
  b: number[];
  name: string;
}

type Cells = Map<number, Segment[]>;
const STREET_CELL = 120;
const STREET_NEAR = 28;
const STREET_KEEP = 45;
const MIN_LENGTH_M = 0.5;
const ROWS_PER_BAND = 4;

// Include the full keep radius on both axes. A query only needs its own cell.
const firstCell = (m: number) => Math.floor((m - STREET_KEEP) / STREET_CELL);
const lastCell = (m: number) => Math.floor((m + STREET_KEEP) / STREET_CELL);
const bandOf = (iz: number) => Math.floor(iz / ROWS_PER_BAND);
// Each band has its own map, so advancing one column skips exactly its number of rows.
const cellKey = (ix: number, iz: number) => ix * ROWS_PER_BAND + iz;

function append<T>(map: Map<number, T[]>, key: number, item: T) {
  const bucket = map.get(key);
  if (bucket) bucket.push(item);
  else map.set(key, [item]);
}

// Group whole streets by the bands they cross. Expand a band into segment buckets only
// when the player first visits it, preserving the original street order for ties.
function streetBands(surface: StreetSource): Map<number, Street[] | Cells> {
  const bands = new Map<number, Street[]>();
  for (const street of [...(surface.streets ?? []), ...(surface.regionStreets ?? [])]) {
    const points = street[1];
    if (points.length < 2) continue;
    let north = Infinity;
    let south = -Infinity;
    for (const point of points) {
      north = Math.min(north, point[1]!);
      south = Math.max(south, point[1]!);
    }
    const last = bandOf(lastCell(south));
    for (let i = bandOf(firstCell(north)); i <= last; i++) append(bands, i, street);
  }
  return bands;
}

function indexBand(streets: Street[], band: number): Cells {
  const start = band * ROWS_PER_BAND;
  const cells: Cells = new Map();
  for (const [name, points] of streets) {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]!;
      const b = points[i]!;
      const low = Math.max(firstCell(Math.min(a[1]!, b[1]!)), start);
      const high = Math.min(lastCell(Math.max(a[1]!, b[1]!)), start + ROWS_PER_BAND - 1);
      if (low > high || Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!) < MIN_LENGTH_M) continue;
      const segment = { a, b, name };
      const last = lastCell(Math.max(a[0]!, b[0]!));
      for (let ix = firstCell(Math.min(a[0]!, b[0]!)); ix <= last; ix++) {
        for (let iz = low; iz <= high; iz++) append(cells, cellKey(ix, iz), segment);
      }
    }
  }
  return cells;
}

export function createStreetLocator(surface: StreetSource): StreetLocator {
  const bands = streetBands(surface);
  let streetName: string | null = null;
  return {
    nearest(x, z) {
      const ix = Math.floor(x / STREET_CELL);
      const iz = Math.floor(z / STREET_CELL);
      const band = bandOf(iz);
      let cells = bands.get(band);
      if (!cells) return null;
      if (Array.isArray(cells)) {
        cells = indexBand(cells, band);
        bands.set(band, cells);
      }
      const bucket = cells.get(cellKey(ix, iz));
      if (!bucket) return null;
      let best: string | null = null;
      let bestSq = Infinity;
      for (const { a, b, name } of bucket) {
        const ax = a[0]!,
          az = a[1]!;
        const ex = b[0]! - ax,
          ez = b[1]! - az;
        const lengthSq = ex * ex + ez * ez;
        const t = Math.min(Math.max(((x - ax) * ex + (z - az) * ez) / lengthSq, 0), 1);
        const distanceSq = (x - (ax + ex * t)) ** 2 + (z - (az + ez * t)) ** 2;
        // At a shared endpoint keep the current street until the player leaves it.
        if (distanceSq < bestSq || (distanceSq === bestSq && name === streetName)) {
          bestSq = distanceSq;
          best = name;
        }
      }
      if (bestSq <= STREET_NEAR ** 2) return (streetName = best);
      if (streetName === best && bestSq <= STREET_KEEP ** 2) return streetName;
      return null;
    },
  };
}
