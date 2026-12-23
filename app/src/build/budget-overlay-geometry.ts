// Fixed vertex layout of the «Бюджет» heat map: every tile owns the same number of vertices, so a
// new heat map over the same grid only rewrites colours. Sections are global (all fills, then all
// hatches, rings, edges, hover) because one mesh draws its triangles in index order: the edges and
// the hover ring must land on top of every fill. Pure: no DOM, no Babylon.
import type { HeightAt } from './paint-layers';

/** Subdivisions per tile side: fills and rings follow the DEM between the corners. */
export const SUB = 6;
const PERIM = 4 * SUB;
export const FILL_VERTS = (SUB + 1) * (SUB + 1);
const FILL_INDICES = SUB * SUB * 6;
export const RING_VERTS = PERIM * 2;
const RING_INDICES = PERIM * 6;
/** Diagonal stripes on an `over` tile. */
export const HATCH_STRIPES = 4;
export const HATCH_VERTS = HATCH_STRIPES * 4;
const HATCH_INDICES = HATCH_STRIPES * 6;

/** Widths as shares of the tile side (920 m in Okhtyrka: 4.6 m edge, 6.4 m ring, 7.4 m hover). */
export const EDGE_SHARE = 0.005;
export const RING_SHARE = 0.007;
export const HATCH_SHARE = 0.006;
export const HOVER_SHARE = 0.008;
const HOVER_CASING = 1.45;
/** Overlay height above the DEM, m (just under the plan ink at OUTLINE_LIFT_M). */
export const HEAT_LIFT_M = 0.4;

/** First vertex of each section for `n` tiles. */
export interface HeatLayout {
  tiles: number;
  fill: number;
  hatch: number;
  ring: number;
  edge: number;
  hoverCasing: number;
  hover: number;
  vertices: number;
}

export function heatLayout(n: number): HeatLayout {
  const fill = 0;
  const hatch = fill + n * FILL_VERTS;
  const ring = hatch + n * HATCH_VERTS;
  const edge = ring + n * RING_VERTS;
  const hoverCasing = edge + n * RING_VERTS;
  const hover = hoverCasing + RING_VERTS;
  return { tiles: n, fill, hatch, ring, edge, hoverCasing, hover, vertices: hover + RING_VERTS };
}

/** [minX, minZ, maxX, maxZ] per tile, flattened. */
export type TileBounds = ArrayLike<number>;

function quad(out: Uint32Array, at: number, a: number, b: number, c: number, d: number): number {
  out[at] = a;
  out[at + 1] = b;
  out[at + 2] = c;
  out[at + 3] = a;
  out[at + 4] = c;
  out[at + 5] = d;
  return at + 6;
}

function ringIndices(out: Uint32Array, at: number, base: number): number {
  for (let k = 0; k < PERIM; k++) {
    const next = (k + 1) % PERIM;
    at = quad(out, at, base + k, base + next, base + PERIM + next, base + PERIM + k);
  }
  return at;
}

export function heatIndices(layout: HeatLayout): Uint32Array {
  const n = layout.tiles;
  const out = new Uint32Array(
    n * (FILL_INDICES + HATCH_INDICES + 2 * RING_INDICES) + 2 * RING_INDICES,
  );
  let at = 0;
  const row = SUB + 1;
  for (let t = 0; t < n; t++) {
    const base = layout.fill + t * FILL_VERTS;
    for (let j = 0; j < SUB; j++)
      for (let i = 0; i < SUB; i++) {
        const v = base + j * row + i;
        at = quad(out, at, v, v + row, v + row + 1, v + 1);
      }
  }
  for (let s = 0; s < n * HATCH_STRIPES; s++) {
    const v = layout.hatch + s * 4;
    at = quad(out, at, v, v + 1, v + 2, v + 3);
  }
  for (let t = 0; t < n; t++) at = ringIndices(out, at, layout.ring + t * RING_VERTS);
  for (let t = 0; t < n; t++) at = ringIndices(out, at, layout.edge + t * RING_VERTS);
  at = ringIndices(out, at, layout.hoverCasing);
  ringIndices(out, at, layout.hover);
  return out;
}

function put(out: Float32Array, vertex: number, x: number, z: number, heightAt: HeightAt): void {
  const p = vertex * 3;
  out[p] = x;
  out[p + 1] = heightAt(x, z) + HEAT_LIFT_M;
  out[p + 2] = z;
}

/** Ring between insets `outer` and `inner` (negative = outside the tile), counter-clockwise. */
export function writeRing(
  out: Float32Array,
  vertex: number,
  b: TileBounds,
  at: number,
  outer: number,
  inner: number,
  heightAt: HeightAt,
): void {
  for (let pass = 0; pass < 2; pass++) {
    const d = pass ? inner : outer;
    const x0 = b[at]! + d,
      z0 = b[at + 1]! + d,
      x1 = b[at + 2]! - d,
      z1 = b[at + 3]! - d;
    const v = vertex + pass * PERIM;
    for (let k = 0; k < SUB; k++) {
      const f = k / SUB;
      put(out, v + k, x0 + (x1 - x0) * f, z0, heightAt);
      put(out, v + SUB + k, x1, z0 + (z1 - z0) * f, heightAt);
      put(out, v + 2 * SUB + k, x1 - (x1 - x0) * f, z1, heightAt);
      put(out, v + 3 * SUB + k, x0, z1 - (z1 - z0) * f, heightAt);
    }
  }
}

/** Collapses a ring to one point: zero-area triangles, nothing rasterised. */
export function hideRing(out: Float32Array, vertex: number): void {
  out.fill(0, vertex * 3, (vertex + RING_VERTS) * 3);
}

function writeHatch(
  out: Float32Array,
  vertex: number,
  b: TileBounds,
  at: number,
  heightAt: HeightAt,
): void {
  const x0 = b[at]!,
    z0 = b[at + 1]!,
    size = b[at + 2]! - x0;
  const half = (size * HATCH_SHARE) / 2 / Math.SQRT2;
  for (let s = 0; s < HATCH_STRIPES; s++) {
    // Stripe z' = x' + c in tile-local coordinates, c spread over (−size, size).
    const c = size * ((2 * (s + 1)) / (HATCH_STRIPES + 1) - 1);
    const ax = c >= 0 ? 0 : -c,
      az = c >= 0 ? c : 0;
    const bx = c >= 0 ? size - c : size,
      bz = c >= 0 ? size : size + c;
    const v = vertex + s * 4;
    put(out, v, x0 + ax - half, z0 + az + half, heightAt);
    put(out, v + 1, x0 + bx - half, z0 + bz + half, heightAt);
    put(out, v + 2, x0 + bx + half, z0 + bz - half, heightAt);
    put(out, v + 3, x0 + ax + half, z0 + az - half, heightAt);
  }
}

/** Every tile's fill, hatch, level ring and edge; the hover rings start hidden. */
export function writeHeatPositions(
  out: Float32Array,
  layout: HeatLayout,
  bounds: TileBounds,
  heightAt: HeightAt,
): void {
  const row = SUB + 1;
  for (let t = 0; t < layout.tiles; t++) {
    const at = t * 4;
    const x0 = bounds[at]!,
      z0 = bounds[at + 1]!;
    const sx = (bounds[at + 2]! - x0) / SUB,
      sz = (bounds[at + 3]! - z0) / SUB;
    const size = bounds[at + 2]! - x0;
    const fill = layout.fill + t * FILL_VERTS;
    for (let j = 0; j <= SUB; j++)
      for (let i = 0; i <= SUB; i++)
        put(out, fill + j * row + i, x0 + i * sx, z0 + j * sz, heightAt);
    writeHatch(out, layout.hatch + t * HATCH_VERTS, bounds, at, heightAt);
    const edge = size * EDGE_SHARE;
    writeRing(out, layout.edge + t * RING_VERTS, bounds, at, 0, edge, heightAt);
    writeRing(
      out,
      layout.ring + t * RING_VERTS,
      bounds,
      at,
      edge,
      edge + size * RING_SHARE,
      heightAt,
    );
  }
  hideRing(out, layout.hoverCasing);
  hideRing(out, layout.hover);
}

/** Hover ring straddling the edge of tile `t`, with a darker casing on both sides. */
export function writeHover(
  out: Float32Array,
  layout: HeatLayout,
  bounds: TileBounds,
  t: number,
  heightAt: HeightAt,
): void {
  const at = t * 4;
  const w = (bounds[at + 2]! - bounds[at]!) * HOVER_SHARE;
  writeRing(out, layout.hoverCasing, bounds, at, -w * HOVER_CASING, w * HOVER_CASING, heightAt);
  writeRing(out, layout.hover, bounds, at, -w, w, heightAt);
}

/** Writes RGBA to `count` vertices starting at `vertex`. */
export function writeColour(
  out: Float32Array,
  vertex: number,
  count: number,
  rgb: readonly number[],
  alpha: number,
): void {
  for (let v = vertex; v < vertex + count; v++) {
    const p = v * 4;
    out[p] = rgb[0]!;
    out[p + 1] = rgb[1]!;
    out[p + 2] = rgb[2]!;
    out[p + 3] = alpha;
  }
}
