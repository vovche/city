// What can be seen of a car from outside: parallel views from all around find the triangles that
// are never seen (seats, engine, inner sheets), the side each sheet shows, and how much of the sky
// reaches every corner (baked ambient occlusion).
import { areaNormal, boundsOf, flipped, type Triangle, type Vec3 } from './soup';

/** Views over the sphere, a little below the horizon included: people look up at a bumper. */
const VIEW_COUNT = 260;
const LOWEST_VIEW_Y = -0.22;
const PIXEL_M = 0.006;
const DEPTH_BIAS_M = 0.02;
/** A sheet seen this much from its back as well is drawn from both sides. */
const BOTH_SIDES_SHARE = 0.25;

interface View {
  direction: Vec3;
  right: Vec3;
  up: Vec3;
  width: number;
  height: number;
  left: number;
  top: number;
}

/** Fibonacci directions towards the viewer. */
function directions(): Vec3[] {
  const out: Vec3[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < VIEW_COUNT; i++) {
    const y = 1 - ((1 - LOWEST_VIEW_Y) * (i + 0.5)) / VIEW_COUNT;
    const r = Math.sqrt(1 - y * y);
    out.push([Math.cos(i * golden) * r, y, Math.sin(i * golden) * r]);
  }
  return out;
}

const dot3 = (a: Vec3, p: Vec3): number => a[0] * p[0] + a[1] * p[1] + a[2] * p[2];

function viewOf(direction: Vec3, triangles: readonly Triangle[]): View {
  const flat = Math.hypot(direction[0], direction[2]) || 1;
  const right: Vec3 = [direction[2] / flat, 0, -direction[0] / flat];
  const up: Vec3 = [
    direction[1] * right[2] - direction[2] * right[1],
    direction[2] * right[0] - direction[0] * right[2],
    direction[0] * right[1] - direction[1] * right[0],
  ];
  const { min, max } = boundsOf(triangles);
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let corner = 0; corner < 8; corner++) {
    const p = [0, 1, 2].map(i => (corner & (1 << i) ? max[i]! : min[i]!)) as Vec3;
    x0 = Math.min(x0, dot3(right, p));
    x1 = Math.max(x1, dot3(right, p));
    y0 = Math.min(y0, dot3(up, p));
    y1 = Math.max(y1, dot3(up, p));
  }
  const size = (a: number, b: number): number => Math.ceil((b - a) / PIXEL_M) + 2;
  return {
    direction,
    right,
    up,
    left: x0,
    top: y0,
    width: size(x0, x1),
    height: size(y0, y1),
  };
}

interface Layer {
  depth: Float32Array;
  ids: Int32Array;
}

function draw(view: View, triangles: readonly Triangle[]): Layer {
  const { width, height } = view;
  const depth = new Float32Array(width * height).fill(-Infinity);
  const ids = new Int32Array(width * height).fill(-1);
  triangles.forEach(({ corners }, id) => {
    const [a, b, c] = corners.map(({ p }) => [
      (dot3(view.right, p) - view.left) / PIXEL_M,
      (dot3(view.up, p) - view.top) / PIXEL_M,
      dot3(view.direction, p),
    ]) as [Vec3, Vec3, Vec3];
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-9) return;
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
    const x1 = Math.min(width - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
    const y1 = Math.min(height - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const v = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / area;
        const w = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / area;
        if (v < 0 || w < 0 || v + w > 1) continue;
        const z = a[2] + (b[2] - a[2]) * v + (c[2] - a[2]) * w;
        const at = y * width + x;
        if (z <= depth[at]!) continue;
        depth[at] = z;
        ids[at] = id;
      }
  });
  return { depth, ids };
}

/** Only what is seen from outside, each sheet turned towards the viewer. */
export function visibleOnly(triangles: readonly Triangle[]): Triangle[] {
  const front = new Uint32Array(triangles.length);
  const back = new Uint32Array(triangles.length);
  const normals = triangles.map(areaNormal);
  for (const direction of directions()) {
    const view = viewOf(direction, triangles);
    const { ids } = draw(view, triangles);
    for (const id of ids) {
      if (id < 0) continue;
      if (dot3(normals[id]!, direction) >= 0) front[id]!++;
      else back[id]!++;
    }
  }
  const out: Triangle[] = [];
  triangles.forEach((triangle, i) => {
    const seen = front[i]! + back[i]!;
    if (seen === 0) return;
    if (front[i]! >= seen * BOTH_SIDES_SHARE) out.push(triangle);
    if (back[i]! > seen * BOTH_SIDES_SHARE) out.push(flipped(triangle));
  });
  return out;
}

/** Share of the open sky over a point (0 = closed in, 1 = open), for each point and its normal. */
export function skyAccess(triangles: readonly Triangle[], points: Vec3[], normals: Vec3[]) {
  const open = new Float64Array(points.length);
  const total = new Float64Array(points.length);
  for (const direction of directions()) {
    const view = viewOf(direction, triangles);
    const { depth } = draw(view, triangles);
    for (let i = 0; i < points.length; i++) {
      const weight = dot3(normals[i]!, direction);
      if (weight <= 0.05) continue;
      total[i]! += weight;
      const p = points[i]!;
      const x = Math.round((dot3(view.right, p) - view.left) / PIXEL_M);
      const y = Math.round((dot3(view.up, p) - view.top) / PIXEL_M);
      const seen = depth[Math.min(view.height - 1, y) * view.width + Math.min(view.width - 1, x)]!;
      if (seen <= dot3(direction, p) + DEPTH_BIAS_M) open[i]! += weight;
    }
  }
  return Array.from(open, (value, i) => (total[i]! > 0 ? value / total[i]! : 0.25));
}
