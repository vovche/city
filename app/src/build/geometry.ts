// Pure planar geometry of the city editor (world metres; x east, z south, y up). A footprint is
// the four ground corners of a drive.json building row, in order, after the session's edit.

/** [x, z] in world metres. */
export type Pt = readonly [number, number];
export type Quad = readonly [Pt, Pt, Pt, Pt];

export interface FootprintEdit {
  /** centre shift, metres */
  dx: number;
  /** centre shift, metres */
  dz: number;
  /** extra rotation, radians, counter-clockwise seen from above (east turns north) */
  yaw: number;
  /** multipliers of the outline's own long (`length`) and short (`width`) side; 1 = unchanged */
  length?: number;
  width?: number;
  /** palette materials; absent = the world's own */
  wall?: string;
  roof?: string;
  remove?: true;
}

export const NO_EDIT: FootprintEdit = { dx: 0, dz: 0, yaw: 0 };

/** Corners of a drive.json row `[x0,z0, x1,z1, x2,z2, x3,z3, base, top]`. */
export function rowCorners(row: readonly number[]): Quad {
  return [
    [row[0]!, row[1]!],
    [row[2]!, row[3]!],
    [row[4]!, row[5]!],
    [row[6]!, row[7]!],
  ];
}

export function quadCentre(quad: Quad): Pt {
  return [
    (quad[0][0] + quad[1][0] + quad[2][0] + quad[3][0]) / 4,
    (quad[0][1] + quad[1][1] + quad[2][1] + quad[3][1]) / 4,
  ];
}

/** Rotates the corner order so the longest edge comes first (a stable "long axis"). */
export function longAxisFirst(quad: Quad): Quad {
  let best = 0;
  let bestLength = -1;
  for (let i = 0; i < 4; i++) {
    const a = quad[i]!;
    const b = quad[(i + 1) % 4]!;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length > bestLength) {
      bestLength = length;
      best = i;
    }
  }
  return [quad[best]!, quad[(best + 1) % 4]!, quad[(best + 2) % 4]!, quad[(best + 3) % 4]!];
}

export interface Size {
  /** long side, metres */
  length: number;
  /** short side, metres */
  width: number;
}

/** Long and short side of the outline (the first two edges of `longAxisFirst`). */
export function quadSize(quad: Quad): Size {
  const q = longAxisFirst(quad);
  const a = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]);
  const b = Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1]);
  return { length: Math.max(a, b), width: Math.min(a, b) };
}

/**
 * The outline scaled about its centre along its own long (`length`) and short (`width`) side —
 * the generator's `stretch_along_long_side`. A rectangle stays a rectangle.
 */
export function stretchQuad(quad: Quad, length: number, width: number): Quad {
  if (length === 1 && width === 1) return quad;
  const q = longAxisFirst(quad);
  const [cx, cz] = quadCentre(quad);
  const ax = q[1][0] - q[0][0];
  const az = q[1][1] - q[0][1];
  const a = Math.hypot(ax, az) || 1;
  const ux = ax / a;
  const uz = az / a;
  // Short side from the last corner to the first: the edge that starts the long one.
  const bx = q[0][0] - q[3][0];
  const bz = q[0][1] - q[3][1];
  const b = Math.hypot(bx, bz) || 1;
  const wx = bx / b;
  const wz = bz / b;
  return q.map(([x, z]) => {
    const rx = x - cx;
    const rz = z - cz;
    const along = rx * ux + rz * uz;
    const across = rx * wx + rz * wz;
    return [
      cx + ux * along * length + wx * across * width,
      cz + uz * along * length + wz * across * width,
    ] as Pt;
  }) as unknown as Quad;
}

/** Rectangle of `length` x `width` metres about (x, z); its long axis turned by `yaw` from east. */
export function rectQuad(x: number, z: number, yaw: number, length: number, width: number): Quad {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const half = length / 2;
  const other = width / 2;
  const at = (lx: number, lz: number): Pt => [x + lx * cos + lz * sin, z - lx * sin + lz * cos];
  return [at(-half, -other), at(half, -other), at(half, other), at(-half, other)];
}

/** Regular polygon (a tree crown seen from above). */
export function disc(x: number, z: number, radius: number, sides = 8): Pt[] {
  return Array.from({ length: sides }, (_, k) => {
    const angle = (k / sides) * Math.PI * 2;
    return [x + Math.cos(angle) * radius, z + Math.sin(angle) * radius] as Pt;
  });
}

/** Distance from a point to a segment. */
export function segmentDistance(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const t = Math.max(
    0,
    Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1e-12)),
  );
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t);
}

/** A strip of the given width along a polyline (each segment a quad). */
export function strip(pts: readonly Pt[], width: number): Pt[][] {
  const out: Pt[][] = [];
  for (let k = 0; k + 1 < pts.length; k++) {
    const a = pts[k]!;
    const b = pts[k + 1]!;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const length = Math.hypot(dx, dz) || 1;
    const nx = (-dz / length) * (width / 2);
    const nz = (dx / length) * (width / 2);
    out.push([
      [a[0] + nx, a[1] + nz],
      [b[0] + nx, b[1] + nz],
      [b[0] - nx, b[1] - nz],
      [a[0] - nx, a[1] - nz],
    ]);
  }
  return out;
}

/** The footprint stretched by `length`/`width`, rotated about its centre by `yaw`, shifted by (dx, dz). */
export function applyEdit(quad: Quad, edit: FootprintEdit): Quad {
  if (edit.length !== undefined || edit.width !== undefined)
    quad = stretchQuad(quad, edit.length ?? 1, edit.width ?? 1);
  const [cx, cz] = quadCentre(quad);
  const cos = Math.cos(edit.yaw);
  const sin = Math.sin(edit.yaw);
  return quad.map(([x, z]) => {
    const rx = x - cx;
    const rz = z - cz;
    return [cx + rx * cos + rz * sin + edit.dx, cz - rx * sin + rz * cos + edit.dz] as const;
  }) as unknown as Quad;
}

export function isEdited(edit: FootprintEdit): boolean {
  return edit.dx !== 0 || edit.dz !== 0 || edit.yaw !== 0;
}

/** Even-odd test; the same formula as `build_world.py` `_inside`. */
export function pointInQuad(p: Pt, quad: Quad): boolean {
  const [x, y] = p;
  let hit = false;
  for (let k = 0; k < 4; k++) {
    const a = quad[k]!;
    const b = quad[(k + 1) % 4]!;
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1] || 1e-12) + a[0])
      hit = !hit;
  }
  return hit;
}

/** Index of the first footprint containing the point, or -1. */
export function pickBuilding(quads: readonly Quad[], p: Pt): number {
  for (let i = 0; i < quads.length; i++) if (pointInQuad(p, quads[i]!)) return i;
  return -1;
}

export interface Box {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
}

export function quadBox(quad: Quad): Box {
  const xs = quad.map(c => c[0]);
  const zs = quad.map(c => c[1]);
  return {
    minX: Math.min(...xs),
    minZ: Math.min(...zs),
    maxX: Math.max(...xs),
    maxZ: Math.max(...zs),
  };
}

/** True when the boxes overlap after growing `a` by `margin` on every side. */
export function boxesNear(a: Box, b: Box, margin: number): boolean {
  return (
    b.maxX >= a.minX - margin &&
    b.minX <= a.maxX + margin &&
    b.maxZ >= a.minZ - margin &&
    b.minZ <= a.maxZ + margin
  );
}

export interface Ray {
  origin: readonly [number, number, number];
  /** unit direction, y negative (looking down) */
  dir: readonly [number, number, number];
}

const GROUND_ITERATIONS = 4;
const MIN_DOWNWARD = 1e-6;

/**
 * Where a looking-down ray meets the terrain: the ray is cut by a level plane, the ground height
 * is sampled where that landed, and the cut is repeated — a few steps converge on a slope.
 * Returns null for a ray that does not point down.
 */
export function groundHit(ray: Ray, heightAt: (x: number, z: number) => number): Pt | null {
  if (ray.dir[1] >= -MIN_DOWNWARD) return null;
  let height = heightAt(ray.origin[0], ray.origin[2]);
  let p: Pt = [ray.origin[0], ray.origin[2]];
  for (let i = 0; i < GROUND_ITERATIONS; i++) {
    const t = (height - ray.origin[1]) / ray.dir[1];
    p = [ray.origin[0] + ray.dir[0] * t, ray.origin[2] + ray.dir[2] * t];
    height = heightAt(p[0], p[1]);
  }
  return p;
}

export function wrapAngle(a: number): number {
  const twoPi = Math.PI * 2;
  return a - Math.floor((a + Math.PI) / twoPi) * twoPi;
}
