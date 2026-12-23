// Directed street network of the editor's «Трафік» preview: the effective streets (package +
// session) as straight directed edges between road-graph nodes, with a spawn grid. No Babylon,
// no DOM. Rebuilt only when the network changes, never per frame.
import { roadGraph, roadNodeKey, type RoadGraph } from './road-graph';
import type { Street } from './road-source';

/** Cruise speed per drivable class, m/s. A class missing here carries no preview traffic. */
export const PREVIEW_SPEED_MPS: Readonly<Record<string, number>> = {
  motorway: 16,
  trunk: 15,
  primary: 13,
  secondary: 12,
  tertiary: 11,
  unclassified: 9,
  residential: 9,
  living_street: 5,
  service: 6,
  track: 5,
  road: 8,
};

/** Colour role of an edge: a mapped street, a changed or new one, one cut off from the city. */
export const EDGE_TONE = { base: 0, changed: 1, isolated: 2 } as const;
export type EdgeTone = (typeof EDGE_TONE)[keyof typeof EDGE_TONE];

/** Spawn grid cell, m. */
export const TRAFFIC_CELL_M = 128;
const CELL_BIAS = 1 << 15;

/** `motorway_link` drives like `motorway`; footways, paths and steps carry no cars. */
export function previewSpeed(kind: string): number {
  return PREVIEW_SPEED_MPS[kind.endsWith('_link') ? kind.slice(0, -5) : kind] ?? 0;
}

export const cellKey = (x: number, z: number): number =>
  (Math.floor(x / TRAFFIC_CELL_M) + CELL_BIAS) * 65536 +
  (Math.floor(z / TRAFFIC_CELL_M) + CELL_BIAS);

/** Directed edges come in twin pairs: `e ^ 1` runs the same segment the other way. */
export interface TrafficNetwork {
  readonly edgeCount: number;
  readonly from: Int32Array;
  readonly to: Int32Array;
  /** Edge start, unit direction, length (m), heading atan2(uz, ux), cruise speed (m/s). */
  readonly ax: Float64Array;
  readonly az: Float64Array;
  readonly ux: Float64Array;
  readonly uz: Float64Array;
  readonly length: Float64Array;
  readonly heading: Float64Array;
  readonly speed: Float32Array;
  readonly tone: Uint8Array;
  /** CSR adjacency: the edges leaving node n are `out[outStart[n] .. outStart[n + 1])`. */
  readonly outStart: Int32Array;
  readonly out: Int32Array;
  /** Reuse the street graph's lookup. No per-edge strings on a rebuild. */
  readonly nodeByPosition: RoadGraph['nodeByPosition'];
  /** Spawn grid: cell → undirected edges (`e >> 1`) passing it, and the road length inside it. */
  readonly cells: ReadonlyMap<number, readonly number[]>;
  readonly cellLength: ReadonlyMap<number, number>;
  readonly totalLengthM: number;
  /** Drivable nodes with one neighbour (cars U-turn there) and with three or more. */
  readonly deadEnds: number;
  readonly junctions: number;
}

/** Only occupied edges need a new id. Check direction and adjacency, as a new street may split a segment. */
export function matchingTrafficEdge(old: TrafficNetwork, e: number, next: TrafficNetwork): number {
  const start = next.nodeByPosition.get(roadNodeKey(old.ax[e]!, old.az[e]!));
  if (start === undefined) return -1;
  const end = next.nodeByPosition.get(roadNodeKey(old.ax[e ^ 1]!, old.az[e ^ 1]!));
  if (end === undefined) return -1;
  for (let i = next.outStart[start]!; i < next.outStart[start + 1]!; i++) {
    const candidate = next.out[i]!;
    if (next.to[candidate] === end) return candidate;
  }
  return -1;
}

export interface NetworkOptions {
  /** The road graph of exactly these `roads` (SessionStore.graph); built when absent. */
  graph?: RoadGraph;
  /** Street ids to mark as changed; default: every session way (`r/…`). */
  changed?: Iterable<string>;
}

function find(parent: Int32Array, i: number): number {
  while (parent[i] !== i) {
    parent[i] = parent[parent[i]!]!;
    i = parent[i]!;
  }
  return i;
}

export function buildTrafficNetwork(
  roads: readonly Street[],
  options: NetworkOptions = {},
): TrafficNetwork {
  const graph = options.graph ?? roadGraph(roads);
  const changed = options.changed
    ? new Set(options.changed)
    : new Set(roads.flatMap(r => (r.id?.startsWith('r/') ? [r.id] : [])));
  const nodeCount = graph.nodes.length;
  // Undirected segments, one per node pair, the first drivable way to list it wins.
  const seen = new Set<number>();
  const pa: number[] = [],
    pb: number[] = [],
    pSpeed: number[] = [],
    pChanged: boolean[] = [];
  graph.paths.forEach((path, way) => {
    const road = roads[way];
    const speed = road ? previewSpeed(road.kind) : 0;
    if (!speed) return;
    const isChanged = !!road!.id && changed.has(road!.id);
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]!,
        b = path[i]!;
      if (a === b) continue;
      const key = Math.min(a, b) * nodeCount + Math.max(a, b);
      if (seen.has(key)) continue;
      seen.add(key);
      pa.push(a);
      pb.push(b);
      pSpeed.push(speed);
      pChanged.push(isChanged);
    }
  });
  const pairs = pa.length,
    edgeCount = pairs * 2;
  const from = new Int32Array(edgeCount),
    to = new Int32Array(edgeCount);
  const ax = new Float64Array(edgeCount),
    az = new Float64Array(edgeCount),
    ux = new Float64Array(edgeCount),
    uz = new Float64Array(edgeCount),
    length = new Float64Array(edgeCount),
    heading = new Float64Array(edgeCount);
  const speed = new Float32Array(edgeCount),
    tone = new Uint8Array(edgeCount);
  const degree = new Int32Array(nodeCount);
  const parent = new Int32Array(nodeCount);
  for (let n = 0; n < nodeCount; n++) parent[n] = n;
  for (let k = 0; k < pairs; k++) {
    const a = pa[k]!,
      b = pb[k]!;
    degree[a]!++;
    degree[b]!++;
    parent[find(parent, a)] = find(parent, b);
    const e = 2 * k,
      reverse = e + 1;
    const [sx, sz] = graph.nodes[a]!.at,
      [tx, tz] = graph.nodes[b]!.at;
    const len = Math.hypot(tx - sx, tz - sz);
    from[e] = to[reverse] = a;
    from[reverse] = to[e] = b;
    ax[e] = sx;
    az[e] = sz;
    ax[reverse] = tx;
    az[reverse] = tz;
    length[e] = length[reverse] = len;
    speed[e] = speed[reverse] = pSpeed[k]!;
    if (len > 0) {
      // Keep signed zero consistent with each directed segment at the atan2 branch cut.
      ux[e] = (tx - sx) / len;
      uz[e] = (tz - sz) / len;
      ux[reverse] = (sx - tx) / len;
      uz[reverse] = (sz - tz) / len;
    } else {
      ux[e] = ux[reverse] = 1;
    }
    heading[e] = Math.atan2(uz[e]!, ux[e]!);
    heading[reverse] = Math.atan2(uz[reverse]!, ux[reverse]!);
  }
  // A component without a single mapped edge is cut off from the city (cf. roadGraph).
  const anchored = new Uint8Array(nodeCount);
  for (let k = 0; k < pairs; k++) if (!pChanged[k]) anchored[find(parent, pa[k]!)] = 1;
  for (let k = 0; k < pairs; k++) {
    const t = !anchored[find(parent, pa[k]!)]
      ? EDGE_TONE.isolated
      : pChanged[k]
        ? EDGE_TONE.changed
        : EDGE_TONE.base;
    tone[2 * k] = tone[2 * k + 1] = t;
  }
  const outStart = new Int32Array(nodeCount + 1);
  for (let e = 0; e < edgeCount; e++) outStart[from[e]! + 1]!++;
  for (let n = 0; n < nodeCount; n++) outStart[n + 1]! += outStart[n]!;
  const fill = outStart.slice(0, nodeCount);
  const out = new Int32Array(edgeCount);
  for (let e = 0; e < edgeCount; e++) out[fill[from[e]!]!++] = e;
  let deadEnds = 0,
    junctions = 0;
  for (let n = 0; n < nodeCount; n++) {
    if (degree[n] === 1) deadEnds++;
    else if (degree[n]! >= 3) junctions++;
  }
  // Sample each segment at half-cell steps so a long rural edge lands in every cell it crosses.
  const cells = new Map<number, number[]>(),
    cellLength = new Map<number, number>();
  let totalLengthM = 0;
  for (let k = 0; k < pairs; k++) {
    const e = 2 * k,
      len = length[e]!;
    totalLengthM += len;
    const steps = Math.max(1, Math.ceil(len / (TRAFFIC_CELL_M / 2)));
    let last = -1;
    for (let i = 0; i < steps; i++) {
      const s = ((i + 0.5) / steps) * len;
      const cell = cellKey(ax[e]! + ux[e]! * s, az[e]! + uz[e]! * s);
      cellLength.set(cell, (cellLength.get(cell) ?? 0) + len / steps);
      if (cell === last) continue;
      last = cell;
      const list = cells.get(cell);
      if (list) list.push(k);
      else cells.set(cell, [k]);
    }
  }
  return {
    edgeCount,
    from,
    to,
    ax,
    az,
    ux,
    uz,
    length,
    heading,
    speed,
    tone,
    outStart,
    out,
    nodeByPosition: graph.nodeByPosition,
    cells,
    cellLength,
    totalLengthM,
    deadEnds,
    junctions,
  };
}
