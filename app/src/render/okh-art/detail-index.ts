/** World-space triangle soups bucketed by patch, and the triangle tests run against them. */
import type { MeshLayerId } from '../layer-families';

export const PATCH_M = 32;
/** Triangles are bucketed with this margin, so a patch only ever reads its own bucket. */
const MARGIN_M = 2;
/** A corrupt or continent-sized triangle must not allocate millions of buckets. */
const MAX_PATCHES_PER_TRIANGLE = 4096;
/** Offset and stride that pack two signed patch coordinates into one number. */
const KEY_OFFSET_PATCHES = 32768;
const KEY_STRIDE_PATCHES = 65536;
/** Plan-view area (twice, m²) under which a triangle has no interior. */
const DEGENERATE_AREA_M2 = 1e-9;
/** Barycentric tolerance (unitless) so shared edges have no cracks. */
const EDGE_TOLERANCE = 1e-6;

/** A mesh already in world space. */
export interface Soup {
  positions: Float32Array;
  indices: ArrayLike<number>;
  material: string;
  layer: MeshLayerId;
  /** Far tiles only exclude; they never grow detail. */
  near: boolean;
}

export interface TileIndex {
  soups: Soup[];
  /** patch key -> flat [soup, first index, ...] */
  buckets: Map<number, number[]>;
}

export function patchKey(px: number, pz: number) {
  return (px + KEY_OFFSET_PATCHES) * KEY_STRIDE_PATCHES + (pz + KEY_OFFSET_PATCHES);
}

/** Buckets triangles [from, to) (index offsets) of one soup. */
export function indexTriangles(index: TileIndex, soup: number, from: number, to: number) {
  const { positions: p, indices } = index.soups[soup]!;
  for (let i = from; i < to; i += 3) {
    const a = indices[i]! * 3,
      b = indices[i + 1]! * 3,
      c = indices[i + 2]! * 3;
    const x0 = Math.floor((Math.min(p[a]!, p[b]!, p[c]!) - MARGIN_M) / PATCH_M);
    const x1 = Math.floor((Math.max(p[a]!, p[b]!, p[c]!) + MARGIN_M) / PATCH_M);
    const z0 = Math.floor((Math.min(p[a + 2]!, p[b + 2]!, p[c + 2]!) - MARGIN_M) / PATCH_M);
    const z1 = Math.floor((Math.max(p[a + 2]!, p[b + 2]!, p[c + 2]!) + MARGIN_M) / PATCH_M);
    if (!((x1 - x0 + 1) * (z1 - z0 + 1) <= MAX_PATCHES_PER_TRIANGLE)) continue;
    for (let px = x0; px <= x1; px++)
      for (let pz = z0; pz <= z1; pz++) {
        const key = patchKey(px, pz);
        let list = index.buckets.get(key);
        if (!list) index.buckets.set(key, (list = []));
        list.push(soup, i);
      }
  }
}

export type Triangle = [number, number, number, number, number, number, number, number, number];

export function read(soup: Soup, i: number, t: Triangle) {
  for (let v = 0; v < 3; v++) {
    const at = soup.indices[i + v]! * 3;
    t[v * 3] = soup.positions[at]!;
    t[v * 3 + 1] = soup.positions[at + 1]!;
    t[v * 3 + 2] = soup.positions[at + 2]!;
  }
}

/** Height of the triangle under (x, z), or undefined outside its plan view. */
export function heightAt(t: Triangle, x: number, z: number): number | undefined {
  const [ax, ay, az, bx, by, bz, cx, cy, cz] = t;
  const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
  if (Math.abs(d) < DEGENERATE_AREA_M2) return;
  const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d;
  const v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
  if (u < -EDGE_TOLERANCE || v < -EDGE_TOLERANCE || u + v > 1 + EDGE_TOLERANCE) return;
  return u * ay + v * by + (1 - u - v) * cy;
}

function segmentDistance2(x: number, z: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax,
    dz = bz - az;
  const length = dx * dx + dz * dz;
  const s = length ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / length)) : 0;
  return (x - ax - dx * s) ** 2 + (z - az - dz * s) ** 2;
}

/** Whether the triangle's plan view comes within r of (x, z). Walls count as segments. */
export function touches(t: Triangle, x: number, z: number, r: number) {
  const [ax, , az, bx, , bz, cx, , cz] = t;
  if (
    Math.min(ax, bx, cx) > x + r ||
    Math.max(ax, bx, cx) < x - r ||
    Math.min(az, bz, cz) > z + r ||
    Math.max(az, bz, cz) < z - r
  )
    return false;
  return (
    heightAt(t, x, z) !== undefined ||
    Math.min(
      segmentDistance2(x, z, ax, az, bx, bz),
      segmentDistance2(x, z, bx, bz, cx, cz),
      segmentDistance2(x, z, cx, cz, ax, az),
    ) <
      r * r
  );
}
