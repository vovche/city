// The built map read for placing things beside roads and houses (tools/rides, tools/vending).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const APP = resolve(import.meta.dirname, '..');
/** The projection of the map generator (map/generator/build_region.py). */
const LAT0 = 50.3115386;
const LON0 = 34.8868923;
const M_PER_DEG_LAT = 110574;
const M_PER_DEG_LON = 111320 * Math.cos((LAT0 * Math.PI) / 180);
/** Road widths of the generator (map/generator/road_trees.py), m. */
export const WIDTHS: Record<string, number> = {
  motorway: 22, trunk: 21, primary: 18, secondary: 15, tertiary: 11,
  unclassified: 7, residential: 7, living_street: 6, service: 4, pedestrian: 6,
}; // prettier-ignore
export type P = [number, number];
export const drive = JSON.parse(readFileSync(`${APP}/public/okhtyrka/drive.json`, 'utf8')) as {
  spawn: { x: number; z: number };
  buildings: number[][];
  regionBuildings: number[][];
  regionFences: number[][];
  cars: number[][];
  roads: [string, P[]][];
  regionRoads: [string, P[]][];
};

const CELL_M = 160;

export function grid<T>() {
  const cells = new Map<string, T[]>();
  return {
    add(item: T, x0: number, z0: number, x1: number, z1: number) {
      for (let i = Math.floor(x0 / CELL_M); i <= Math.floor(x1 / CELL_M); i++)
        for (let j = Math.floor(z0 / CELL_M); j <= Math.floor(z1 / CELL_M); j++) {
          const key = `${i},${j}`;
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key)!.push(item);
        }
    },
    near(x: number, z: number, r: number): Set<T> {
      const found = new Set<T>();
      for (let i = Math.floor((x - r) / CELL_M); i <= Math.floor((x + r) / CELL_M); i++)
        for (let j = Math.floor((z - r) / CELL_M); j <= Math.floor((z + r) / CELL_M); j++)
          for (const item of cells.get(`${i},${j}`) ?? []) found.add(item);
      return found;
    },
  };
}

export const segment = (x: number, z: number, a: P, b: P): number => {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const t = Math.max(
    0,
    Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)),
  );
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
};
export const inside = (x: number, z: number, ring: readonly P[]): boolean => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i]!;
    const [bx, bz] = ring[j]!;
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) hit = !hit;
  }
  return hit;
};

export const roads = [...drive.roads, ...drive.regionRoads];
export const lines = grid<{ a: P; b: P; half: number }>();
for (const [kind, points] of roads)
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const half = (WIDTHS[kind] ?? 7) / 2;
    lines.add(
      { a, b, half },
      Math.min(a[0], b[0]) - half,
      Math.min(a[1], b[1]) - half,
      Math.max(a[0], b[0]) + half,
      Math.max(a[1], b[1]) + half,
    );
  }
export const houses = grid<P[]>();
export const centres = grid<P>();
for (const row of [...drive.buildings, ...drive.regionBuildings]) {
  if (row.length < 4) continue;
  const ring: P[] =
    row.length >= 8
      ? [0, 2, 4, 6].map(i => [row[i]!, row[i + 1]!] as P)
      : [[row[0]!, row[1]!], [row[2]!, row[1]!], [row[2]!, row[3]!], [row[0]!, row[3]!]]; // prettier-ignore
  const xs = ring.map(p => p[0]);
  const zs = ring.map(p => p[1]);
  const box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] as const;
  houses.add(ring, ...box);
  const c: P = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
  centres.add(c, ...c, ...c);
}
export const water = grid<{ ring: P[]; closed: boolean; half: number }>();
for (const file of ['inputs/osm.json', 'region-inputs/osm-region.json']) {
  const map = JSON.parse(readFileSync(`${APP}/../map/${file}`, 'utf8')) as {
    elements: {
      tags?: Record<string, string>;
      geometry?: { lat: number; lon: number }[];
      members?: { geometry?: { lat: number; lon: number }[] }[];
    }[];
  };
  for (const { tags, geometry, members } of map.elements) {
    if (!tags || !(tags.natural === 'water' || tags.natural === 'wetland' || tags.waterway))
      continue;
    for (const part of geometry ? [geometry] : (members ?? []).map(m => m.geometry ?? [])) {
      const ring = part.map(({ lat, lon }): P => [
        (lon - LON0) * M_PER_DEG_LON,
        (LAT0 - lat) * M_PER_DEG_LAT,
      ]);
      if (ring.length < 2) continue;
      const first = ring[0]!;
      const last = ring[ring.length - 1]!;
      const closed = !tags.waterway && first[0] === last[0] && first[1] === last[1];
      const half = tags.waterway === 'river' ? 25 : 8;
      const xs = ring.map(p => p[0]);
      const zs = ring.map(p => p[1]);
      water.add(
        { ring, closed, half },
        Math.min(...xs) - half,
        Math.min(...zs) - half,
        Math.max(...xs) + half,
        Math.max(...zs) + half,
      );
    }
  }
}
export const cars = grid<P>();
for (const [x, z] of drive.cars) cars.add([x!, z!], x!, z!, x!, z!);

/** Clear of carriageways, houses, water and parked cars. */
export function fits(x: number, z: number, wallM = 1.2, verge = 0.3): boolean {
  for (const { a, b, half } of lines.near(x, z, 12))
    if (segment(x, z, a, b) < half + verge) return false;
  for (const ring of houses.near(x, z, 4)) {
    if (inside(x, z, ring)) return false;
    for (let i = 0; i < ring.length; i++)
      if (segment(x, z, ring[i]!, ring[(i + 1) % ring.length]!) < wallM) return false;
  }
  for (const { ring, closed, half } of water.near(x, z, 30)) {
    if (closed && inside(x, z, ring)) return false;
    for (let i = 1; i < ring.length; i++)
      if (segment(x, z, ring[i - 1]!, ring[i]!) < (closed ? 6 : half)) return false;
  }
  for (const [cx, cz] of cars.near(x, z, 4)) if (Math.hypot(cx - x, cz - z) < 3) return false;
  return true;
}
