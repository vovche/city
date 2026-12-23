// Splits a point, a polyline or a polygon over the near city tiles, so one change spanning
// several tiles is counted once in total, not once per tile. Pure (no DOM, no Babylon).
import type { Pt } from './geometry';
import type { TileBudgetIndex } from './tile-budget-types';

/** Polylines are cut into pieces at most this long before tile assignment, metres. */
export const LINE_STEP_M = 5;
/** Polygon sampling: at most this many samples per side of the bounding box. */
const AREA_SAMPLES_PER_SIDE = 64;
/** Finest polygon sampling step, metres. */
const AREA_MIN_STEP_M = 1;

/** Receives a tile id (null = outside the near grid) and the share of the amount there. */
export type Sink = (tile: string | null, amount: number) => void;

export function tileAt(index: TileBudgetIndex, x: number, z: number): string | null {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  const col = Math.floor((x - index.origin[0]) / index.tileSize);
  const row = Math.floor((z - index.origin[1]) / index.tileSize);
  if (col < 0 || row < 0 || col >= index.grid || row >= index.grid) return null;
  return `${col}_${row}`;
}

export function spreadPoint(index: TileBudgetIndex, [x, z]: Pt, amount: number, sink: Sink): void {
  if (amount !== 0) sink(tileAt(index, x, z), amount);
}

export function lineLength(pts: readonly Pt[]): number {
  let total = 0;
  for (let i = 1; i < pts.length; i++)
    total += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
  return total;
}

/** `perM` × length, split by where each piece of the polyline lies. */
export function spreadLine(
  index: TileBudgetIndex,
  pts: readonly Pt[],
  perM: number,
  sink: Sink,
): void {
  if (perM === 0) return;
  const shares = new Map<string | null, number>();
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1]!,
      [bx, bz] = pts[i]!;
    const length = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.ceil(length / LINE_STEP_M));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      const tile = tileAt(index, ax + (bx - ax) * t, az + (bz - az) * t);
      shares.set(tile, (shares.get(tile) ?? 0) + (length / n) * perM);
    }
  }
  for (const [tile, amount] of shares) sink(tile, amount);
}

export function polygonArea(pts: readonly Pt[]): number {
  let twice = 0;
  for (let i = 0; i < pts.length; i++) {
    const [ax, az] = pts[i]!,
      [bx, bz] = pts[(i + 1) % pts.length]!;
    twice += ax * bz - bx * az;
  }
  return Math.abs(twice) / 2;
}

function inside([x, z]: Pt, pts: readonly Pt[]): boolean {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, az] = pts[i]!,
      [bx, bz] = pts[j]!;
    if (az > z !== bz > z && x < ax + ((bx - ax) * (z - az)) / (bz - az)) hit = !hit;
  }
  return hit;
}

/** `total` split over tiles in proportion to the polygon area that lies in each. */
export function spreadArea(
  index: TileBudgetIndex,
  poly: readonly Pt[],
  total: number,
  sink: Sink,
): void {
  if (total === 0 || poly.length < 3) return;
  let minX = Infinity,
    minZ = Infinity,
    maxX = -Infinity,
    maxZ = -Infinity;
  for (const [x, z] of poly) {
    minX = Math.min(minX, x);
    minZ = Math.min(minZ, z);
    maxX = Math.max(maxX, x);
    maxZ = Math.max(maxZ, z);
  }
  const step = Math.max(
    AREA_MIN_STEP_M,
    (maxX - minX) / AREA_SAMPLES_PER_SIDE,
    (maxZ - minZ) / AREA_SAMPLES_PER_SIDE,
  );
  const counts = new Map<string | null, number>();
  let hits = 0;
  for (let x = minX + step / 2; x < maxX; x += step)
    for (let z = minZ + step / 2; z < maxZ; z += step)
      if (inside([x, z], poly)) {
        const tile = tileAt(index, x, z);
        counts.set(tile, (counts.get(tile) ?? 0) + 1);
        hits++;
      }
  if (!hits) {
    // A sliver thinner than the step: give it to the tile of its vertex centroid.
    const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length;
    const cz = poly.reduce((s, p) => s + p[1], 0) / poly.length;
    sink(tileAt(index, cx, cz), total);
    return;
  }
  for (const [tile, n] of counts) sink(tile, (total * n) / hits);
}
