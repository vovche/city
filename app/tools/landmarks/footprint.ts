// Where the generator puts a landmark: the footprint of its OSM outline, the turn of its long
// axis and the ground under it (map/generator/stages/27_asset_landmarks.py). Pure.

export type Point = readonly [x: number, z: number];

const LAT = 50.3115386;
const LON = 34.8868923;
const METRES_PER_LAT = 110574;
const METRES_PER_LON = 111320 * Math.cos((LAT * Math.PI) / 180);

export interface OsmElement {
  id: number;
  type?: string;
  geometry?: ({ lat: number; lon: number } | null)[];
  members?: { role?: string; geometry?: ({ lat: number; lon: number } | null)[] }[];
}

export const toWorld = ({ lat, lon }: { lat: number; lon: number }): Point => [
  (lon - LON) * METRES_PER_LON,
  -(lat - LAT) * METRES_PER_LAT,
];

/** Twice the signed area. */
const doubleArea = (ring: readonly Point[]): number =>
  ring.reduce((sum, [x, z], i) => {
    const [nx, nz] = ring[(i + 1) % ring.length]!;
    return sum + x * nz - nx * z;
  }, 0);

/** The largest outer ring, without the repeated last corner. */
export function outlineOf({ geometry, members }: OsmElement): Point[] {
  const rings = geometry
    ? [geometry]
    : (members ?? []).filter(m => m.role !== 'inner').map(m => m.geometry ?? []);
  const worlds = rings.map(ring => {
    const points = ring.filter(p => p !== null).map(toWorld);
    const [first, last] = [points[0], points.at(-1)];
    if (
      first &&
      last &&
      first !== last &&
      Math.hypot(first[0] - last[0], first[1] - last[1]) < 0.01
    )
      points.pop();
    return points;
  });
  return worlds.reduce((a, b) => (Math.abs(doubleArea(b)) > Math.abs(doubleArea(a)) ? b : a), []);
}

export function centroid(ring: readonly Point[]): Point {
  const area = doubleArea(ring);
  let [cx, cz] = [0, 0];
  ring.forEach(([x, z], i) => {
    const [nx, nz] = ring[(i + 1) % ring.length]!;
    const cross = x * nz - nx * z;
    cx += (x + nx) * cross;
    cz += (z + nz) * cross;
  });
  return [cx / (3 * area), cz / (3 * area)];
}

function convexHull(points: readonly Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: readonly Point[]): Point[] => {
    const out: Point[] = [];
    for (const p of list) {
      while (out.length > 1) {
        const [a, b] = [out.at(-2)!, out.at(-1)!];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

/** Angle of the long side of the smallest rectangle around the ring; it points east. */
export function longAxis(ring: readonly Point[]): number {
  const hull = convexHull(ring);
  let best = { area: Infinity, ux: 1, uz: 0 };
  hull.forEach(([ax, az], i) => {
    const [bx, bz] = hull[(i + 1) % hull.length]!;
    const length = Math.hypot(bx - ax, bz - az);
    const [ux, uz] = [(bx - ax) / length, (bz - az) / length];
    const along = hull.map(([x, z]) => x * ux + z * uz);
    const across = hull.map(([x, z]) => z * ux - x * uz);
    const long = Math.max(...along) - Math.min(...along);
    const wide = Math.max(...across) - Math.min(...across);
    if (long * wide < best.area - 1e-6)
      best = { area: long * wide, ...(long >= wide ? { ux, uz } : { ux: -uz, uz: ux }) };
  });
  let { ux, uz } = best;
  if (ux < -1e-6 || (Math.abs(ux) <= 1e-6 && uz < 0)) [ux, uz] = [-ux, -uz];
  return Math.atan2(uz, ux);
}

export interface Terrain {
  x0: number;
  z0: number;
  cell: number;
  heights: number[][];
}

/** Height of the drawn terrain, whose cells are cut from north-west to south-east. */
export function terrainAt({ x0, z0, cell, heights }: Terrain, x: number, z: number): number {
  const gx = (x - x0) / cell;
  const gz = (z - z0) / cell;
  const [ix, iz] = [Math.floor(gx), Math.floor(gz)];
  const [fx, fz] = [gx - ix, gz - iz];
  const a = heights[iz]![ix]!;
  const b = heights[iz]![ix + 1]!;
  const c = heights[iz + 1]![ix]!;
  const d = heights[iz + 1]![ix + 1]!;
  return fz <= fx ? a + fx * (b - a) + fz * (d - b) : a + fz * (c - a) + fx * (d - c);
}

/** Lowest and highest ground along the walls. */
export function groundAlong(ring: readonly Point[], terrain: Terrain): [low: number, high: number] {
  let [low, high] = [Infinity, -Infinity];
  ring.forEach(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length]!;
    const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 2);
    for (let k = 0; k < steps; k++) {
      const h = terrainAt(terrain, ax + ((bx - ax) * k) / steps, az + ((bz - az) * k) / steps);
      low = Math.min(low, h);
      high = Math.max(high, h);
    }
  });
  return [low, high];
}

/** Distance from a point to the ring, m; 0 inside. */
export function distanceTo(ring: readonly Point[], x: number, z: number): number {
  let inside = false;
  let best = Infinity;
  ring.forEach(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length]!;
    if (az > z !== bz > z && x < ax + ((z - az) * (bx - ax)) / (bz - az)) inside = !inside;
    const [dx, dz] = [bx - ax, bz - az];
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz));
  });
  return inside ? 0 : best;
}
