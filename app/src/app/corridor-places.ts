// The town boundaries in the bundled corridor atlas are immutable. Index the same horizontal
// ray crossings used by the signs and place labels, including holes and detached polygons.
type Point = readonly [number, number];
type Ring = readonly Point[];
interface Settlement {
  name: string;
  x: number;
  z: number;
  radius: number;
  boundary?: readonly (readonly Ring[])[];
}

const ROW_M = 128;
// Leave comparisons at the boundary to the exact distance and ray tests, even after rounding.
const INDEX_MARGIN_M = 1;
const rowOf = (z: number) => Math.floor(z / ROW_M);
const edgesByRow = new WeakMap<Ring, Map<number, number[]>>();

function append<T>(rows: Map<number, T[]>, start: number, end: number, item: T) {
  const last = rowOf(end);
  for (let i = rowOf(start); i <= last; i++) {
    const row = rows.get(i);
    if (row) row.push(item);
    else rows.set(i, [item]);
  }
}

function insideRing(ring: Ring, x: number, z: number): boolean {
  let rows = edgesByRow.get(ring);
  if (!rows) {
    rows = new Map();
    for (let i = 1; i < ring.length; i++) {
      const a = ring[i - 1]![1],
        b = ring[i]![1];
      if (a !== b) append(rows, Math.min(a, b), Math.max(a, b), i);
    }
    edgesByRow.set(ring, rows);
  }
  const edges = rows.get(rowOf(z));
  if (!edges) return false;
  let inside = false;
  for (const i of edges) {
    const [ax, az] = ring[i - 1]!;
    const [bx, bz] = ring[i]!;
    if (az > z !== bz > z && x < ax + ((z - az) * (bx - ax)) / (bz - az)) inside = !inside;
  }
  return inside;
}

export function insideCorridorPlace(place: Settlement, x: number, z: number): boolean {
  if (!place.boundary?.length) return Math.hypot(place.x - x, place.z - z) <= place.radius;
  for (const polygon of place.boundary) {
    if (!polygon[0] || !insideRing(polygon[0], x, z)) continue;
    let inHole = false;
    for (let i = 1; i < polygon.length && !inHole; i++) inHole = insideRing(polygon[i]!, x, z);
    if (!inHole) return true;
  }
  return false;
}

interface Bounds {
  place: Settlement;
  left: number;
  right: number;
}

/** Preserve atlas order when overlapping settlements have the same distance. */
export function indexSettlements(places: readonly Settlement[]) {
  const rows = new Map<number, Bounds[]>();
  for (const place of places) {
    if (!place.boundary?.length) {
      const reach = place.radius + INDEX_MARGIN_M;
      append(rows, place.z - reach, place.z + reach, {
        place,
        left: place.x - reach,
        right: place.x + reach,
      });
      continue;
    }
    let low = Infinity;
    let high = -Infinity;
    let left = Infinity;
    let right = -Infinity;
    for (const polygon of place.boundary) {
      for (const [x, z] of polygon[0] ?? []) {
        low = Math.min(low, z);
        high = Math.max(high, z);
        left = Math.min(left, x);
        right = Math.max(right, x);
      }
    }
    append(rows, low, high, { place, left: left - INDEX_MARGIN_M, right: right + INDEX_MARGIN_M });
  }

  function lookup(x: number, z: number, names?: Set<string>): string | null {
    const row = rows.get(rowOf(z));
    if (!row) return null;
    let nearest: Settlement | undefined;
    for (const { place, left, right } of row) {
      if (x < left || x > right || !insideCorridorPlace(place, x, z)) continue;
      names?.add(place.name);
      if (
        !nearest ||
        Math.hypot(place.x - x, place.z - z) < Math.hypot(nearest.x - x, nearest.z - z)
      )
        nearest = place;
    }
    return nearest?.name ?? null;
  }

  return {
    nearest: lookup,
    namesAt(x: number, z: number) {
      const names = new Set<string>();
      lookup(x, z, names);
      return names;
    },
  };
}
