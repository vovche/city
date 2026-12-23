// Screen-independent plan geometry in metres. A vertex carries its own ink, so a
// street with six colours costs the same one draw call as a monochrome street.
import { disc, type Pt } from './geometry';
import { bounds, triangulate } from './polygon';
import { OUTLINE_LIFT_M, type HeightAt } from './paint-layers';

export const INK = '#153946';
export const PAPER = '#fffbe9';
export const WARNING = '#f34249';
export const HIGHLIGHT = '#f8c145';

const DOT_RING = disc(0, 0, 1, 12);
const BAND_M = 0.32;
const HATCH_M = 5;
const MAX_HATCH_LINES = 600;
const colourCache = new Map<string, readonly number[]>();
function rgb(hex: string): readonly number[] {
  let v = colourCache.get(hex);
  if (!v) {
    const n = Number.parseInt(hex.slice(1), 16);
    v = [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
    colourCache.set(hex, v);
  }
  return v;
}

/** Even-odd scanlines survive concavities. Count each shared vertex exactly once. */
export function hatch(poly: readonly Pt[], spacing = HATCH_M): [Pt, Pt][] {
  if (poly.length < 3 || !(spacing > 0)) return [];
  const result: [Pt, Pt][] = [];
  const { minX, maxX, minZ, maxZ } = bounds(poly);
  const lo = minX + minZ,
    hi = maxX + maxZ;
  const step = Math.max(spacing * Math.SQRT2, (hi - lo) / MAX_HATCH_LINES);
  // Integer steps bound the work even for an imported polygon far from the origin.
  const start = Math.ceil(lo / step) * step;
  for (let k = 0; k <= MAX_HATCH_LINES; k++) {
    const u = start + k * step;
    if (u >= hi) break;
    const xs: number[] = [];
    for (let i = 0; i < poly.length; i++) {
      const [x, z] = poly[i]!,
        b = poly[(i + 1) % poly.length]!;
      const aU = x + z,
        bU = b[0] + b[1];
      if (aU > u === bU > u) continue;
      xs.push(x + ((u - aU) / (bU - aU)) * (b[0] - x));
    }
    xs.sort((a, b) => a - b);
    for (let j = 0; j + 1 < xs.length; j += 2) {
      const a = xs[j]!,
        b = xs[j + 1]!;
      if (b - a > BAND_M)
        result.push([
          [a, u - a],
          [b, u - b],
        ]);
    }
  }
  return result;
}

export class Ink {
  readonly positions: number[] = [];
  readonly indices: number[] = [];
  readonly colors: number[] = [];
  constructor(private readonly heightAt: HeightAt) {}

  vertex([x, z]: Pt, hex: string, alpha: number, lift = 0, light = 1): number {
    const id = this.positions.length / 3;
    this.point(x, z, rgb(hex), alpha, lift, light);
    return id;
  }

  // Avoid allocating point arrays and looking up the same colour per vertex
  // in the two hot paths: curb lines and circular handles.
  private point(
    x: number,
    z: number,
    col: readonly number[],
    alpha: number,
    lift: number,
    light = 1,
  ): void {
    this.positions.push(x, this.heightAt(x, z) + OUTLINE_LIFT_M + lift, z);
    this.colors.push(col[0]! * light, col[1]! * light, col[2]! * light, alpha);
  }

  private triangles(start: number, count: number): void {
    for (let i = 1; i + 1 < count; i++) this.indices.push(start, start + i, start + i + 1);
  }

  /** Use for convex primitives only. */
  fan(poly: readonly Pt[], hex: string, alpha: number, lift = 0): void {
    const start = this.positions.length / 3;
    const col = rgb(hex);
    for (const p of poly) this.point(p[0], p[1], col, alpha, lift);
    this.triangles(start, poly.length);
  }
  fill(poly: readonly Pt[], hex: string, alpha: number, lift = 0): void {
    for (const tri of triangulate(poly)) this.fan(tri, hex, alpha, lift);
  }
  dot(at: Pt, r: number, hex: string, alpha = 1, lift = 0): void {
    const start = this.positions.length / 3;
    const col = rgb(hex);
    for (const p of DOT_RING) this.point(at[0] + p[0] * r, at[1] + p[1] * r, col, alpha, lift);
    this.triangles(start, DOT_RING.length);
  }
  line(a: Pt, b: Pt, width: number, hex: string, alpha: number, lift = 0): void {
    const dx = b[0] - a[0],
      dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    if (len < 0.001) return;
    const nx = (-dz * width) / (2 * len),
      nz = (dx * width) / (2 * len);
    const start = this.positions.length / 3;
    const col = rgb(hex);
    this.point(a[0] + nx, a[1] + nz, col, alpha, lift);
    this.point(b[0] + nx, b[1] + nz, col, alpha, lift);
    this.point(b[0] - nx, b[1] - nz, col, alpha, lift);
    this.point(a[0] - nx, a[1] - nz, col, alpha, lift);
    this.triangles(start, 4);
  }
  path(
    pts: readonly Pt[],
    width: number,
    hex: string,
    alpha: number,
    close = false,
    lift = 0,
  ): void {
    for (let i = 1; i < pts.length; i++) this.line(pts[i - 1]!, pts[i]!, width, hex, alpha, lift);
    if (close && pts.length > 2) this.line(pts.at(-1)!, pts[0]!, width, hex, alpha, lift);
  }
  shade(poly: readonly Pt[], hex: string, alpha = 0.75, lift = 0, spacing = HATCH_M): void {
    for (const [a, b] of hatch(poly, spacing)) this.line(a, b, BAND_M, hex, alpha, lift);
  }
  handle(p: Pt, r: number, hex: string): void {
    this.dot(p, r * 1.2, INK);
    this.dot(p, r, PAPER);
    this.dot(p, r * 0.62, hex);
  }
  demolition(poly: readonly Pt[], lift = 0): void {
    this.path(poly, 0.65, WARNING, 1, true, lift);
    this.shade(poly, WARNING, 1, lift, 2.25);
  }
}
