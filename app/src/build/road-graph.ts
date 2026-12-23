// A planar street graph for the editor. Mapped roads join at shared OSM vertices,
// not at every projected crossing (bridges). New at-grade ways also split crossed edges.
import { segmentDistance, type Pt } from './geometry';
import type { Street } from './road-source';
import { ROAD_WIDTH } from './plan';

export const ROAD_SNAP_M = 6;
const ANGLE_STEP = Math.PI / 12; // 15 degrees
const EPS_M = 0.001;

export interface RoadNode {
  at: Pt;
  adjacent: Set<number>;
  ways: Set<number>;
  component: number;
}
export interface RoadGraph {
  /** Millimetre grid shared with the traffic preview when matching edited segments. */
  readonly nodeByPosition: ReadonlyMap<string, number>;
  nodes: RoadNode[];
  paths: number[][];
  deadEnds: RoadNode[];
  disconnected: Set<number>;
}

interface Edge {
  a: Pt;
  b: Pt;
  way: number;
  splits: Pt[];
}
const squared = (a: Pt, b: Pt) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;

function crossing(first: Edge, second: Edge): void {
  const { a, b } = first,
    { a: c, b: d } = second;
  if (
    Math.min(a[0], b[0]) > Math.max(c[0], d[0]) + EPS_M ||
    Math.min(c[0], d[0]) > Math.max(a[0], b[0]) + EPS_M ||
    Math.min(a[1], b[1]) > Math.max(c[1], d[1]) + EPS_M ||
    Math.min(c[1], d[1]) > Math.max(a[1], b[1]) + EPS_M
  )
    return;
  const ux = b[0] - a[0],
    uz = b[1] - a[1],
    vx = d[0] - c[0],
    vz = d[1] - c[1];
  const det = ux * vz - uz * vx;
  if (Math.abs(det) < 1e-9) {
    for (const p of [a, b]) if (segmentDistance(p, c, d) < EPS_M) second.splits.push(p);
    for (const p of [c, d]) if (segmentDistance(p, a, b) < EPS_M) first.splits.push(p);
    return;
  }
  const t = ((c[0] - a[0]) * vz - (c[1] - a[1]) * vx) / det;
  const s = ((c[0] - a[0]) * uz - (c[1] - a[1]) * ux) / det;
  // At a decimal T-junction round-off can put the parameter just outside
  // [0, 1]. Reuse the exact endpoint to avoid adding a tiny extra edge.
  const et = EPS_M / Math.hypot(ux, uz),
    es = EPS_M / Math.hypot(vx, vz);
  if (t < -et || t > 1 + et || s < -es || s > 1 + es) return;
  let hit: Pt;
  if (t <= et) hit = a;
  else if (t >= 1 - et) hit = b;
  else if (s <= es) hit = c;
  else if (s >= 1 - es) hit = d;
  else hit = [a[0] + ux * t, a[1] + uz * t];
  first.splits.push(hit);
  second.splits.push(hit);
}

export const roadNodeKey = (x: number, z: number): string =>
  Math.round(x / EPS_M) + ',' + Math.round(z / EPS_M);

export function roadGraph(roads: readonly Street[]): RoadGraph {
  const nodes: RoadNode[] = [],
    index = new Map<string, number>();
  const paths: number[][] = roads.map(() => []);
  const edges: Edge[] = [];
  const fresh = (way: number) => roads[way]!.id?.startsWith('r/') === true;
  for (const [way, road] of roads.entries()) {
    for (let i = 1; i < road.pts.length; i++) {
      const a = road.pts[i - 1]!,
        b = road.pts[i]!;
      if (squared(a, b) > 0) edges.push({ a, b, way, splits: [a, b] });
    }
  }
  for (const [i, edge] of edges.entries()) {
    if (!fresh(edge.way)) continue;
    for (const [j, other] of edges.entries()) {
      if (edge === other || (j < i && fresh(other.way))) continue;
      crossing(edge, other);
    }
  }
  for (const { a, way, splits } of edges) {
    const path = paths[way]!;
    if (splits.length > 2) splits.sort((p, q) => squared(a, p) - squared(a, q));
    for (const at of splits) {
      const key = roadNodeKey(at[0], at[1]);
      let id = index.get(key);
      if (id === undefined) {
        id = nodes.length;
        index.set(key, id);
        nodes.push({ at, ways: new Set(), adjacent: new Set(), component: -1 });
      }
      const node = nodes[id]!;
      node.ways.add(way);
      const last = path.at(-1);
      if (last === id) continue;
      if (last !== undefined) {
        node.adjacent.add(last);
        nodes[last]!.adjacent.add(id);
      }
      path.push(id);
    }
  }
  // Anchor on the largest mapped component, so adding a long isolated polyline cannot
  // make a whole city appear disconnected. An all-new isolated network has no anchor.
  let main = -1,
    max = 0;
  for (const [i, root] of nodes.entries()) {
    if (root.component !== -1) continue;
    const queue = [root];
    root.component = i;
    let mapped = 0;
    for (const node of queue) {
      for (const way of node.ways)
        if (!fresh(way)) {
          mapped++;
          break;
        }
      for (const next of node.adjacent) {
        const neighbour = nodes[next]!;
        if (neighbour.component !== -1) continue;
        neighbour.component = i;
        queue.push(neighbour);
      }
    }
    if (mapped > max) {
      main = i;
      max = mapped;
    }
  }
  const disconnected = new Set<number>();
  paths.forEach((path, i) => {
    if (path.length && nodes[path[0]!]!.component !== main) disconnected.add(i);
  });
  return {
    nodes,
    paths,
    nodeByPosition: index,
    disconnected,
    deadEnds: nodes.filter(node => node.adjacent.size === 1),
  };
}

export function snapRoad(
  point: Pt,
  previous: Pt | undefined,
  nodes: readonly RoadNode[],
  free: boolean,
): Pt {
  if (free) return point;
  let nearest: Pt | undefined;
  let best = ROAD_SNAP_M ** 2;
  for (const { at } of nodes) {
    const d = squared(point, at);
    if (d <= best) {
      best = d;
      nearest = at;
    }
  }
  if (nearest) return nearest;
  if (!previous) return point;
  const dx = point[0] - previous[0],
    dz = point[1] - previous[1];
  const theta = Math.round(Math.atan2(dz, dx) / ANGLE_STEP) * ANGLE_STEP;
  const length = Math.hypot(dx, dz);
  return [previous[0] + Math.cos(theta) * length, previous[1] + Math.sin(theta) * length];
}

/** B1 additionally snaps both ends within 4 m of an existing way end at bake time.
 * Catch a resulting sub-metre segment before accepting even a freehand Shift click. */
export function bakeEndpoints(pts: readonly Pt[], roads: readonly Street[]): Pt[] {
  const points = [...pts];
  const existing = roads.filter(r => !r.id?.startsWith('r/'));
  for (const i of [0, points.length - 1]) {
    const p = points[i]!;
    let best = 4 ** 2;
    for (const road of existing)
      for (const q of [road.pts[0]!, road.pts.at(-1)!]) {
        const d = squared(p, q);
        if (d <= best) {
          best = d;
          points[i] = q;
        }
      }
  }
  return points;
}

export function pickRoad(point: Pt, roads: readonly Street[], reach = 0): Street | null {
  let best = Infinity,
    selected: Street | null = null;
  for (const road of roads) {
    const half = (ROAD_WIDTH[road.kind] ?? 5) / 2;
    for (let i = 1; i < road.pts.length; i++) {
      const d = segmentDistance(point, road.pts[i - 1]!, road.pts[i]!);
      if (d <= half + reach && d < best) {
        best = d;
        selected = road;
      }
    }
  }
  return selected;
}
