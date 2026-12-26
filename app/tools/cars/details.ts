// Small parts the originals lack: door gaps and registration plates, laid on the body by casting
// rays at it.
import { PLATE_HEIGHT_M, PLATE_WIDTH_M } from './plate';
import type { Recipe } from './recipes';
import { cross, sub, unit, type Bounds, type Corner, type Triangle, type Vec3 } from './soup';

const GAP_HALF_WIDTH_M = 0.004;
const GAP_LIFT_M = 0.0015;
const GAP_STEP_M = 0.05;
const PLATE_LIFT_M = 0.008;

/** Material names of the added parts; `classify` in build.ts knows them. */
export const GAP_MATERIAL = 'added-gap';
export const PLATE_MATERIAL = 'added-plate';
export const CORE_MATERIAL = 'added-core';

/** Free space between the dark core and the outside of the car, m. */
const CORE_INSET = { side: 0.36, bottom: 0.24, ends: 0.42 };
const CORE_HEIGHT_SHARE = 0.4;

/** Outermost hit of a line parallel to `axis` (0 = x, 2 = z) at the other two coordinates. */
export function castAt(
  triangles: readonly Triangle[],
  axis: 0 | 2,
  side: 1 | -1,
  along: number,
  y: number,
): { p: Vec3; n: Vec3 } | null {
  const other = axis === 0 ? 2 : 0;
  let best: { p: Vec3; n: Vec3 } | null = null;
  for (const triangle of triangles) {
    const [a, b, c] = triangle.corners.map(({ p }) => p) as [Vec3, Vec3, Vec3];
    const area = (b[other] - a[other]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[other] - a[other]);
    if (Math.abs(area) < 1e-10) continue;
    const v = ((along - a[other]) * (c[1] - a[1]) - (y - a[1]) * (c[other] - a[other])) / area;
    const w = ((b[other] - a[other]) * (y - a[1]) - (b[1] - a[1]) * (along - a[other])) / area;
    if (v < 0 || w < 0 || v + w > 1) continue;
    const depth = a[axis] + (b[axis] - a[axis]) * v + (c[axis] - a[axis]) * w;
    if (best && depth * side <= best.p[axis] * side) continue;
    const p: Vec3 = [0, y, 0];
    p[axis] = depth;
    p[other] = along;
    let n = unit(cross(sub(b, a), sub(c, a)));
    if (n[axis] * side < 0) n = [-n[0], -n[1], -n[2]];
    best = { p, n };
  }
  return best;
}

function quad(corners: Vec3[], n: Vec3, uv: [number, number][], material: string): Triangle[] {
  const at = (i: number): Corner => ({ p: [...corners[i]!], n: [...n], uv: [...uv[i]!] });
  const [ab, ac] = [sub(corners[1]!, corners[0]!), sub(corners[2]!, corners[0]!)];
  const facing = cross(ab, ac);
  const outward = facing[0] * n[0] + facing[1] * n[1] + facing[2] * n[2] > 0;
  const order = outward ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
  return [0, 3].map(i => ({
    corners: [at(order[i]!), at(order[i + 1]!), at(order[i + 2]!)],
    material,
    image: -1,
  }));
}

const NO_UV: [number, number][] = [
  [0, 0],
  [0, 0],
  [0, 0],
  [0, 0],
];

export function doorGaps(triangles: readonly Triangle[], seams: Recipe['seams'] = []): Triangle[] {
  const out: Triangle[] = [];
  for (const side of [1, -1] as const)
    for (const line of seams)
      for (let i = 1; i < line.length; i++) {
        const [z0, y0] = line[i - 1]!;
        const [z1, y1] = line[i]!;
        const length = Math.hypot(z1 - z0, y1 - y0);
        const across = [
          (-(y1 - y0) / length) * GAP_HALF_WIDTH_M,
          ((z1 - z0) / length) * GAP_HALF_WIDTH_M,
        ];
        const steps = Math.ceil(length / GAP_STEP_M);
        const hits = Array.from({ length: steps + 1 }, (_, s) =>
          castAt(triangles, 0, side, z0 + ((z1 - z0) * s) / steps, y0 + ((y1 - y0) * s) / steps),
        );
        for (let s = 1; s < hits.length; s++) {
          const [a, b] = [hits[s - 1], hits[s]];
          if (!a || !b) continue;
          const edge = ({ p, n }: { p: Vec3; n: Vec3 }, k: number): Vec3 => [
            p[0] + n[0] * GAP_LIFT_M,
            p[1] + across[1]! * k,
            p[2] + across[0]! * k,
          ];
          out.push(
            ...quad([edge(a, 1), edge(b, 1), edge(b, -1), edge(a, -1)], a.n, NO_UV, GAP_MATERIAL),
          );
        }
      }
  return out;
}

/** A dark box inside the body: grilles and wheel arches must not show the street behind. */
export function core({ min, max }: Bounds): Triangle[] {
  const low: Vec3 = [min[0] + CORE_INSET.side, CORE_INSET.bottom, min[2] + CORE_INSET.ends];
  const high: Vec3 = [
    max[0] - CORE_INSET.side,
    max[1] * CORE_HEIGHT_SHARE,
    max[2] - CORE_INSET.ends,
  ];
  return [0, 1, 2].flatMap(axis =>
    [low, high].flatMap((end, i) => {
      const [a, b] = [(axis + 1) % 3, (axis + 2) % 3] as [number, number];
      const corners = [low, high].flatMap((first, k) =>
        (k ? [high, low] : [low, high]).map(second => {
          const p: Vec3 = [0, 0, 0];
          p[axis] = end[axis]!;
          p[a] = first[a]!;
          p[b] = second[b]!;
          return p;
        }),
      );
      const n: Vec3 = [0, 0, 0];
      n[axis] = i ? 1 : -1;
      return quad(corners, n, NO_UV, CORE_MATERIAL);
    }),
  );
}

export function plates(triangles: readonly Triangle[], recipe: Recipe): Triangle[] {
  const out: Triangle[] = [];
  for (const side of [-1, 1] as const) {
    const middle = side < 0 ? recipe.plates.front : recipe.plates.rear;
    // A rear plate leans with the sheet, a front one stands on the bumper; both clears whatever sticks out behind it.
    const depth = (y: number): number =>
      Math.max(
        ...[-1, -0.5, 0, 0.5, 1].map(
          k => (castAt(triangles, 2, side, (k * PLATE_WIDTH_M) / 2, y)?.p[2] ?? -side * 9) * side,
        ),
      );
    const [low, middling, high] = [-0.5, 0, 0.5].map(k =>
      depth(middle + k * PLATE_HEIGHT_M),
    ) as Vec3;
    const bumper = Math.max(low, middling, high);
    const edges = side < 0 ? [bumper, bumper] : [low, high];
    const lift = Math.max(0, middling - (edges[0]! + edges[1]!) / 2) + PLATE_LIFT_M;
    const corner = (right: number, up: number): Vec3 => [
      // Seen from outside, the right edge is at −x behind the car's nose and at +x at its tail.
      (right - 0.5) * PLATE_WIDTH_M * side,
      middle + (up - 0.5) * PLATE_HEIGHT_M,
      (edges[up]! + lift) * side,
    ];
    const uv: [number, number][] = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    out.push(
      ...quad(
        uv.map(([r, u]) => corner(r, u)),
        [0, 0, side],
        uv,
        PLATE_MATERIAL,
      ),
    );
  }
  return out;
}
