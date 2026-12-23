// Planar geometry shared by the zone tool, file validation and the blueprint. Metres in XZ.
import { boxesNear, type Box, type Pt } from './geometry';

export const POLYGON_MAX_POINTS = 200;
export const POLYGON_MIN_M2 = 25;
export const POLYGON_MAX_M2 = 1_000_000;
const OVERLAP_M2 = 1e-6; // Same allowance as build_data.py.
const EPS = 1e-9;
type Triangle = readonly [Pt, Pt, Pt];

export function bounds(pts: readonly Pt[]): Box {
  let minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity;
  for (const [x, z] of pts) {
    minX = Math.min(minX, x);
    minZ = Math.min(minZ, z);
    maxX = Math.max(maxX, x);
    maxZ = Math.max(maxZ, z);
  }
  return { minX, minZ, maxX, maxZ };
}

function turn(a: Pt, b: Pt, c: Pt): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function signedArea(pts: readonly Pt[]): number {
  let twice = 0;
  for (let i = 1; i + 1 < pts.length; i++) twice += turn(pts[0]!, pts[i]!, pts[i + 1]!);
  return twice / 2;
}

export const polygonArea = (pts: readonly Pt[]): number => Math.abs(signedArea(pts));

export function insidePolygon([x, z]: Pt, pts: readonly Pt[]): boolean {
  let inside = false;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!,
      b = pts[(i + 1) % pts.length]!;
    if (a[1] > z !== b[1] > z && x < a[0] + ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]))
      inside = !inside;
  }
  return inside;
}

function intersects(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  if (!boxesNear(bounds([a, b]), bounds([c, d]), 0)) return false;
  return turn(a, b, c) * turn(a, b, d) <= 0 && turn(c, d, a) * turn(c, d, b) <= 0;
}

export function polygonProblem(pts: readonly Pt[]): 'points' | 'self-intersection' | 'area' | null {
  const n = pts.length;
  if (
    n < 3 ||
    n > POLYGON_MAX_POINTS ||
    pts.some(p => !Number.isFinite(p[0]) || !Number.isFinite(p[1]))
  )
    return 'points';
  for (let i = 0; i < n; i++) {
    const a = pts[i]!,
      b = pts[(i + 1) % n]!,
      c = pts[(i + 2) % n]!;
    // Adjacent edges may meet at a single vertex but must not double back.
    if (
      Math.abs(turn(a, b, c)) < EPS &&
      (a[0] - b[0]) * (c[0] - b[0]) + (a[1] - b[1]) * (c[1] - b[1]) >= 0
    )
      return 'self-intersection';
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (intersects(a, b, pts[j]!, pts[(j + 1) % n]!)) return 'self-intersection';
    }
  }
  const area = polygonArea(pts);
  return Number.isFinite(area) && area >= POLYGON_MIN_M2 && area <= POLYGON_MAX_M2 ? null : 'area';
}

/** Ear clipping of a simple ring, including concave lots. Always returns CCW triangles. */
export function triangulate(poly: readonly Pt[]): Triangle[] {
  const ring = [...poly];
  if (signedArea(ring) < 0) ring.reverse();
  const out: Triangle[] = [];
  while (ring.length >= 3) {
    const n = ring.length;
    let found = false;
    for (let i = 0; i < n; i++) {
      const a = ring[(i + n - 1) % n]!,
        b = ring[i]!,
        c = ring[(i + 1) % n]!;
      const cross = turn(a, b, c);
      if (cross < -EPS) continue;
      if (cross > EPS) {
        if (
          ring.some(
            p =>
              p !== a &&
              p !== b &&
              p !== c &&
              turn(a, b, p) >= -EPS &&
              turn(b, c, p) >= -EPS &&
              turn(c, a, p) >= -EPS,
          )
        )
          continue;
        out.push([a, b, c]);
      }
      ring.splice(i, 1);
      found = true;
      break;
    }
    if (!found) return [];
  }
  return out;
}

// Clip the first triangle against the three interior half-planes of the other.
// Areas, not just edge crossings: coincident lots overlap, shared edges are legal.
function clippedArea(first: Triangle, second: Triangle): number {
  let ring = [...first];
  for (let i = 0; i < 3 && ring.length > 0; i++) {
    const a = second[i]!,
      b = second[(i + 1) % 3]!;
    const next: Pt[] = [];
    let p = ring.at(-1)!,
      from = turn(a, b, p);
    for (const q of ring) {
      const to = turn(a, b, q);
      if (from < 0 !== to < 0) {
        const t = from / (from - to);
        next.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
      if (to >= 0) next.push(q);
      p = q;
      from = to;
    }
    ring = next;
  }
  return polygonArea(ring);
}

export function polygonsOverlap(a: readonly Pt[], b: readonly Pt[]): boolean {
  if (!boxesNear(bounds(a), bounds(b), 0)) return false;
  const other = triangulate(b);
  let total = 0;
  for (const t of triangulate(a))
    for (const u of other) {
      total += clippedArea(t, u);
      if (total > OVERLAP_M2) return true;
    }
  return false;
}
