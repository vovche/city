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
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as Point;
  const flat = Math.hypot(d[0], d[2]);
  const u: Point = flat > 1e-6 ? [-d[2] / flat, 0, d[0] / flat] : [1, 0, 0];
  const v: Point = [
    d[1] * u[2] - d[2] * u[1],
    d[2] * u[0] - d[0] * u[2],
    d[0] * u[1] - d[1] * u[0],
  ];
  const scale = size / 2 / Math.hypot(...v);
  const half = size / 2;
  const base = positions.length / 3;
  for (const end of [a, b]) {
    for (const [su, sv] of [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ] as const) {
      positions.push(
        end[0] + u[0] * half * su + v[0] * scale * sv,
        end[1] + u[1] * half * su + v[1] * scale * sv,
        end[2] + u[2] * half * su + v[2] * scale * sv,
      );
    }
  }
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    indices.push(base + i, base + j, base + 4 + j, base + i, base + 4 + j, base + 4 + i);
  }
}

export function railingGeometry(run: number[]): { positions: number[]; indices: number[] } {
  const positions: number[] = [];
  const indices: number[] = [];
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

  if (points.length < 2 || total <= 0) return { positions, indices };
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
    for (const [a, b] of [
      [left, top],
      [top, right],
      [right, low],
      [low, left],
    ] as const) {
      bar(a, b, 0.018);
    }
  }
  return { positions, indices };
}
