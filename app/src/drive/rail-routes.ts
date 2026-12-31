// Train routes over the Okhtyrka rail network. OSM splits the tracks into ways that meet at
// shared nodes (switches); this builds a small graph from them and picks shuttle routes: smooth
// paths between two dead ends (or world-edge ends) that pass as many level crossings as possible.
// Pure geometry, no Babylon: the crossing module and its tests share it.

export type RailPoint = readonly [number, number, number];

export interface RailInput {
  id: string;
  points: readonly RailPoint[];
}

/** Train route: one polyline with cumulative arc length. */
export interface TrainRoute {
  /** x, y, z per point */
  xyz: Float64Array;
  arc: Float64Array;
  length: number;
}

interface Edge {
  a: number;
  b: number;
  points: RailPoint[];
}

/** Ways meet when their nodes lie this close (the manifest rounds to 0.1 m). */
const JOIN = 2;
/** Smallest allowed cos of the turn between two edges at a switch (≈35°). */
const SMOOTH = 0.82;
/** A crossing belongs to a route when its centre lies this close to the track. */
export const ON_ROUTE = 12;
const MAX_PATHS = 20000;
/**
 * Two trains foul each other where their tracks are this close: the train bodies are 3.1 m wide,
 * so the shared-track block reaches out to where a switch has opened beyond it.
 */
const FOULING = 4;

function dist2(a: RailPoint, b: RailPoint): number {
  return Math.hypot(a[0] - b[0], a[2] - b[2]);
}

/** Splits every way at the nodes another way starts or ends on, and clusters the end nodes. */
function buildGraph(rails: readonly RailInput[]): { edges: Edge[]; degree: number[] } {
  const ends: RailPoint[] = [];
  for (const rail of rails) ends.push(rail.points[0]!, rail.points[rail.points.length - 1]!);
  const nodes: RailPoint[] = [];
  const nodeOf = (p: RailPoint): number => {
    for (let i = 0; i < nodes.length; i++) if (dist2(nodes[i]!, p) <= JOIN) return i;
    nodes.push(p);
    return nodes.length - 1;
  };
  const edges: Edge[] = [];
  for (const rail of rails) {
    let piece: RailPoint[] = [rail.points[0]!];
    for (let i = 1; i < rail.points.length; i++) {
      const p = rail.points[i]!;
      piece.push(p);
      const last = i === rail.points.length - 1;
      if (last || ends.some(e => dist2(e, p) <= JOIN)) {
        if (piece.length >= 2) {
          edges.push({ a: nodeOf(piece[0]!), b: nodeOf(p), points: piece });
        }
        piece = [p];
      }
    }
  }
  const degree = nodes.map(() => 0);
  for (const edge of edges) {
    degree[edge.a]!++;
    degree[edge.b]!++;
  }
  return { edges, degree };
}

function oriented(edge: Edge, forward: boolean): RailPoint[] {
  return forward ? edge.points : edge.points.slice().reverse();
}

/** Unit xz direction leaving (`start`) or entering (`!start`) the polyline, over ~20 m. */
function direction(points: readonly RailPoint[], start: boolean): [number, number] {
  const a = start ? points[0]! : points[points.length - 1]!;
  let b = a;
  for (let k = 1; k < points.length; k++) {
    b = start ? points[k]! : points[points.length - 1 - k]!;
    if (dist2(a, b) >= 20) break;
  }
  const dx = start ? b[0] - a[0] : a[0] - b[0];
  const dz = start ? b[2] - a[2] : a[2] - b[2];
  const l = Math.hypot(dx, dz) || 1;
  return [dx / l, dz / l];
}

export function routeFromPoints(points: readonly RailPoint[]): TrainRoute {
  const xyz = new Float64Array(points.length * 3);
  const arc = new Float64Array(points.length);
  for (let i = 0; i < points.length; i++) {
    xyz[i * 3] = points[i]![0];
    xyz[i * 3 + 1] = points[i]![1];
    xyz[i * 3 + 2] = points[i]![2];
    if (i > 0) arc[i] = arc[i - 1]! + dist2(points[i]!, points[i - 1]!);
  }
  return { xyz, arc, length: arc[points.length - 1]! };
}

function pointSegment(x: number, z: number, a: RailPoint, b: RailPoint): number {
  const dx = b[0] - a[0];
  const dz = b[2] - a[2];
  const l2 = dx * dx + dz * dz;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / l2)) : 0;
  return Math.hypot(a[0] + dx * t - x, a[2] + dz * t - z);
}

function nearPolyline(points: readonly RailPoint[], x: number, z: number, limit: number): boolean {
  for (let i = 1; i < points.length; i++) {
    if (pointSegment(x, z, points[i - 1]!, points[i]!) <= limit) return true;
  }
  return false;
}

export interface Candidate {
  edges: number[];
  /** Length of each graph edge, by edge index (shared by all candidates). */
  edgeLength: readonly number[];
  points: RailPoint[];
  covers: number;
  length: number;
}

/**
 * Every smooth path between two graph leaves (dead ends or ways cut by the world edge), with a
 * bitmask of the crossings it passes. Each path is listed once (from its lower leaf index).
 */
export function candidatePaths(
  rails: readonly RailInput[],
  centres: readonly (readonly [number, number])[],
): Candidate[] {
  const { edges, degree } = buildGraph(rails);
  const edgeCover = edges.map(edge => {
    let mask = 0;
    centres.forEach(([x, z], i) => {
      if (nearPolyline(edge.points, x, z, ON_ROUTE)) mask |= 1 << i;
    });
    return mask;
  });
  const edgeLength = edges.map(edge => {
    let l = 0;
    for (let i = 1; i < edge.points.length; i++) l += dist2(edge.points[i - 1]!, edge.points[i]!);
    return l;
  });
  const out: Candidate[] = [];
  const used = new Set<number>();
  const walk = (
    node: number,
    inDir: [number, number] | null,
    path: { e: number; f: boolean }[],
    start: number,
  ): void => {
    if (out.length >= MAX_PATHS) return;
    if (path.length > 0 && degree[node] === 1 && node > start) {
      const points: RailPoint[] = [];
      let covers = 0;
      let length = 0;
      for (const { e, f } of path) {
        const pts = oriented(edges[e]!, f);
        points.push(...(points.length ? pts.slice(1) : pts));
        covers |= edgeCover[e]!;
        length += edgeLength[e]!;
      }
      out.push({ edges: path.map(p => p.e), edgeLength, points, covers, length });
    }
    edges.forEach((edge, e) => {
      if (used.has(e)) return;
      let forward: boolean;
      if (edge.a === node) forward = true;
      else if (edge.b === node) forward = false;
      else return;
      const pts = oriented(edge, forward);
      const out0 = direction(pts, true);
      if (inDir && inDir[0] * out0[0] + inDir[1] * out0[1] < SMOOTH) return;
      used.add(e);
      path.push({ e, f: forward });
      walk(forward ? edge.b : edge.a, direction(pts, false), path, start);
      path.pop();
      used.delete(e);
    });
  };
  degree.forEach((d, node) => {
    if (d === 1) walk(node, null, [], node);
  });
  return out;
}

function lexGreater(a: readonly number[], b: readonly number[]): boolean {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! > b[i]!;
  return false;
}

function popcount(mask: number): number {
  let n = 0;
  for (let m = mask; m; m &= m - 1) n++;
  return n;
}

/** Length of track (graph edges) two candidate paths have in common. */
function commonLength(a: Candidate, b: Candidate): number {
  let shared = 0;
  for (const e of a.edges) if (b.edges.includes(e)) shared += a.edgeLength[e]!;
  return shared;
}

/**
 * Arc intervals of `route` that run on (or foul) the track of any of `others`, merged across
 * gaps shorter than `join` metres.
 */
export function sharedIntervals(
  route: TrainRoute,
  others: readonly TrainRoute[],
  join = 30,
  limit = FOULING,
): [number, number][] {
  const out: [number, number][] = [];
  const grids = others.map(other => new SegmentGrid(other));
  const { xyz, arc } = route;
  for (let i = 1; i < arc.length; i++) {
    const ax = xyz[(i - 1) * 3]!;
    const az = xyz[(i - 1) * 3 + 2]!;
    const dx = xyz[i * 3]! - ax;
    const dz = xyz[i * 3 + 2]! - az;
    const span = arc[i]! - arc[i - 1]!;
    // Test every ~5 m so a switch opening inside a long segment is found.
    const steps = Math.max(1, Math.ceil(span / 5));
    for (let k = 0; k < steps; k++) {
      const f = (k + 0.5) / steps;
      if (!grids.some(grid => grid.near(ax + dx * f, az + dz * f, limit))) continue;
      const s0 = arc[i - 1]! + (span * k) / steps;
      const s1 = arc[i - 1]! + (span * (k + 1)) / steps;
      const last = out[out.length - 1];
      if (last && s0 - last[1] <= join) last[1] = s1;
      else out.push([s0, s1]);
    }
  }
  return out;
}

/** Segments of a route bucketed on a coarse grid, for nearest-track queries. */
class SegmentGrid {
  private readonly cells = new Map<string, number[]>();
  constructor(
    private readonly route: TrainRoute,
    private readonly cell = 40,
  ) {
    const { xyz } = route;
    for (let i = 1; i < route.arc.length; i++) {
      const x0 = Math.floor(Math.min(xyz[(i - 1) * 3]!, xyz[i * 3]!) / cell);
      const x1 = Math.floor(Math.max(xyz[(i - 1) * 3]!, xyz[i * 3]!) / cell);
      const z0 = Math.floor(Math.min(xyz[(i - 1) * 3 + 2]!, xyz[i * 3 + 2]!) / cell);
      const z1 = Math.floor(Math.max(xyz[(i - 1) * 3 + 2]!, xyz[i * 3 + 2]!) / cell);
      for (let gx = x0; gx <= x1; gx++) {
        for (let gz = z0; gz <= z1; gz++) {
          const key = `${gx},${gz}`;
          const list = this.cells.get(key);
          if (list) list.push(i);
          else this.cells.set(key, [i]);
        }
      }
    }
  }

  /** True when a segment passes within `limit` (≤ cell size) of (x, z). */
  near(x: number, z: number, limit: number): boolean {
    const { xyz } = this.route;
    const gx = Math.floor(x / this.cell);
    const gz = Math.floor(z / this.cell);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        for (const i of this.cells.get(`${gx + dx},${gz + dz}`) ?? []) {
          const a: RailPoint = [xyz[(i - 1) * 3]!, 0, xyz[(i - 1) * 3 + 2]!];
          const b: RailPoint = [xyz[i * 3]!, 0, xyz[i * 3 + 2]!];
          if (pointSegment(x, z, a, b) <= limit) return true;
        }
      }
    }
    return false;
  }
}

/**
 * Up to `max` shuttle routes covering as many crossings as possible: the first route passes the
 * most crossings; each further route adds the most crossings not yet covered, preferring the
 * least track shared with the routes before it. Routes that add no crossing are dropped. Among
 * paths with as many crossings those that `suits` accepts go first.
 */
export function chooseTrainRoutes(
  rails: readonly RailInput[],
  centres: readonly (readonly [number, number])[],
  max = 2,
  suits: (route: TrainRoute) => boolean = () => true,
): TrainRoute[] {
  const candidates = candidatePaths(rails, centres);
  const suited: number[] = [];
  const suitedAt = (i: number): number =>
    (suited[i] ??= Number(suits(routeFromPoints(candidates[i]!.points))));
  const chosen: Candidate[] = [];
  let covered = 0;
  while (chosen.length < max) {
    let best: Candidate | null = null;
    let bestKey: number[] = [];
    for (const [i, c] of candidates.entries()) {
      const gain = popcount(c.covers & ~covered);
      if (gain === 0 || (best && gain < bestKey[0]!)) continue;
      const shared = chosen.reduce((sum, other) => sum + commonLength(c, other), 0);
      // more new crossings, then a suitable one, then less shared track, then the longer run
      const key = [gain, suitedAt(i), -Math.round(shared), Math.round(c.length)];
      if (!best || lexGreater(key, bestKey)) {
        best = c;
        bestKey = key;
      }
    }
    if (!best) break;
    chosen.push(best);
    covered |= best.covers;
  }
  return chosen.map(c => routeFromPoints(c.points));
}
