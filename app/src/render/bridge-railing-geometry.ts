// Shape of one run of bridge railing: posts, a handrail a metre high, two lower rails, bars and a
// row of diamonds under the handrail. Pure: a polyline [x,y,z, …] → triangles.
export const RAIL_HEIGHT_M = 1;
const POST_EVERY_M = 2;
const BAR_EVERY_M = 0.18;
const BOTTOM_RAIL_M = 0.12;
const MIDDLE_RAIL_M = 0.8;
const DIAMOND_EVERY_M = 0.36;

export type Point = [number, number, number];

/** A square bar of side `size` from a to b, without end caps. */
export function addBar(
  positions: number[],
  indices: number[],
  a: Point,
  b: Point,
  size: number,
): void {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    dz = b[2] - a[2];
  const flat = Math.hypot(dx, dz);
  // One axis across the bar horizontally, the other perpendicular to both.
  const ux = flat > 1e-6 ? -dz / flat : 1;
  const uz = flat > 1e-6 ? dx / flat : 0;
  const vx = dy * uz,
    vy = dz * ux - dx * uz,
    vz = -dy * ux;
  const half = size / 2;
  const scale = half / Math.hypot(vx, vy, vz);
  const sx = ux * half,
    sz = uz * half;
  const tx = vx * scale,
    ty = vy * scale,
    tz = vz * scale;
  const base = positions.length / 3;
  for (let end = 0; end < 2; end++) {
    const p = end === 0 ? a : b;
    const x = p[0],
      y = p[1],
      z = p[2];
    positions.push(x + sx + tx, y + ty, z + sz + tz);
    positions.push(x - sx + tx, y + ty, z - sz + tz);
    positions.push(x - sx - tx, y - ty, z - sz - tz);
    positions.push(x + sx - tx, y - ty, z + sz - tz);
  }
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    indices.push(base + i, base + j, base + 4 + j, base + i, base + 4 + j, base + 4 + i);
  }
}

interface Geometry {
  positions: number[];
  indices: number[];
}

/** Append a continuous run to the same buffers even when cuts split the bridge. */
export function railingGeometry(
  run: number[],
  out: Geometry = { positions: [], indices: [] },
): Geometry {
  const { positions, indices } = out;
  const points: Point[] = [];
  for (let i = 0; i + 2 < run.length; i += 3) points.push([run[i]!, run[i + 1]!, run[i + 2]!]);
  const lengths = points
    .slice(1)
    .map((p, i) => Math.hypot(p[0] - points[i]![0], p[2] - points[i]![2]));
  const total = lengths.reduce((sum, v) => sum + v, 0);

  const at = (distance: number, up: number): Point => {
    let left = distance;
    let i = 0;
    while (i < lengths.length - 1 && left > lengths[i]!) left -= lengths[i++]!;
    const a = points[i]!;
    const b = points[i + 1]!;
    const t = lengths[i]! > 0 ? Math.min(1, left / lengths[i]!) : 0;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + up, a[2] + (b[2] - a[2]) * t];
  };

  const bar = (a: Point, b: Point, size: number): void => addBar(positions, indices, a, b, size);

  if (points.length < 2 || total <= 0) return out;
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    for (const [up, size] of [
      [BOTTOM_RAIL_M, 0.04],
      [MIDDLE_RAIL_M, 0.035],
      [RAIL_HEIGHT_M, 0.07],
    ] as const) {
      bar([a[0], a[1] + up, a[2]], [b[0], b[1] + up, b[2]], size);
    }
  }
  const posts = Math.max(1, Math.round(total / POST_EVERY_M));
  for (let i = 0; i <= posts; i++) {
    const s = (total * i) / posts;
    bar(at(s, 0), at(s, RAIL_HEIGHT_M + 0.06), 0.1);
  }
  for (let s = BAR_EVERY_M; s < total; s += BAR_EVERY_M) {
    bar(at(s, BOTTOM_RAIL_M), at(s, MIDDLE_RAIL_M), 0.025);
  }
  const middle = (MIDDLE_RAIL_M + RAIL_HEIGHT_M) / 2;
  const half = DIAMOND_EVERY_M / 2;
  for (let s = half; s + half <= total; s += DIAMOND_EVERY_M) {
    const left = at(s - half / 2, middle);
    const right = at(s + half / 2, middle);
    const top = at(s, RAIL_HEIGHT_M);
    const low = at(s, MIDDLE_RAIL_M);
    bar(left, top, 0.018);
    bar(top, right, 0.018);
    bar(right, low, 0.018);
    bar(low, left, 0.018);
  }
  return out;
}
