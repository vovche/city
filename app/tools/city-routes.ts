// City routes: drive five Okhtyrka routes through the road graph with the free-drive car.
//   bun run routes:city -- [--package dir] [--dist dist] [--port 41064] [--seconds 0]
//     [--headed] [--json report.json] [--out screenshot-dir]
//
// Routes are built from `drive.json` `roads` ([kind, [[x,z], ...]][]), the drivable OSM ways.
// Road vertices within 6 m become one graph node, consecutive vertices become bidirectional
// edges weighted by length, and loose road ends within 12 m are joined so T junctions connect.
// Each route snaps its start/end onto the nearest segment, runs Dijkstra, simplifies the path
// (2 m) and thins the targets to a 15 m step, keeping turn vertices. A missing road or path
// makes the route `skipped` with a reason instead of failing the run.
//
// The car follows the targets with pure pursuit: every ~100 ms it reads `drive.pose()` and
// dispatches marked `KeyboardEvent`s (W always, A or D outside a 0.04 rad dead zone). A target
// counts as reached within 14 m. The route ends on completion, on a 6 s stall below 2 km/h, or
// on the 360 s timeout (`--seconds 0` keeps 360 s; a positive value shortens a smoke run).
// The collision model leaves ~6 km/h on the speedometer while the car is wedged, so the stall
// also uses real displacement: less than 2 km/h of movement over the same 6 s window is stuck.
// Frame stalls (tile imports) freeze that window instead of counting as a stall.
// Each route report has frames p50/p95/max, distance, progress, stuck state, errors and a shot.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { arch, cpus, homedir, loadavg, platform, release, totalmem } from 'node:os';
import { dirname, extname, isAbsolute, resolve, sep } from 'node:path';
import { chromium, type Browser, type Page } from 'playwright-core';
import type { BellStats } from '../src/debug/bell-debug';

const ROOT = resolve(import.meta.dirname, '..');
const DEFAULT_PORT = 41064;
const READY_TIMEOUT_MS = 90_000;
const WORLD_COMPLETE_TIMEOUT_MS = 120_000;
const DRIVE_READY_TIMEOUT_MS = 60_000;
const STREAM_READY_TIMEOUT_MS = 30_000;
/** The brief's route budget; `--seconds N` can shorten it for smoke runs. */
const ROUTE_TIMEOUT_S = 360;
const SETTLE_MS = 1500;
const CONTROL_MS = 100;
const TARGET_RADIUS_M = 14;
const STUCK_SPEED_KMH = 2;
const STUCK_SECONDS = 6;
const STUCK_SPEED_MPS = STUCK_SPEED_KMH / 3.6;
/** 2 km/h of real displacement over the whole 6 s window, in metres. */
const STUCK_MOVE_M = STUCK_SPEED_MPS * STUCK_SECONDS;
const THIN_STEP_M = 15;
/** Road vertices closer than this share one graph node. */
const GRAPH_NODE_M = 6;
/** Loose ends of adjacent roads within this radius are joined. */
const GRAPH_CONNECT_M = 12;
/** A route endpoint may sit this far from the nearest road segment. */
const MAX_SNAP_M = 60;
/** Douglas–Peucker tolerance before the 15 m target spacing is applied. */
const SIMPLIFY_M = 2;
const CHROME_PATH = process.env.BELL_CHROME_PATH ?? '/usr/bin/google-chrome';
const DEFAULT_PACKAGE = resolve(ROOT, 'public/okhtyrka');
const FALLBACK_PACKAGE = resolve(homedir(), '.cache/okhtyrka/citykit-package');
const DEFAULT_REPORT = resolve(homedir(), '.cache/okhtyrka/routes/report.json');
const VIEWPORT = { width: 1280, height: 720 };

interface RouteSpec {
  id: string;
  from: Point;
  to: Point;
}

/** The brief's five origin/destination pairs, in order. */
const ROUTES: readonly RouteSpec[] = [
  // 1. centre → railway station
  { id: 'center-station', from: { x: 573, z: 356 }, to: { x: 2097, z: -633 } },
  // 2. centre → Cathedral Square
  { id: 'center-cathedral', from: { x: 573, z: 356 }, to: { x: 271, z: 1217 } },
  // 3. centre → panel district
  { id: 'center-panel', from: { x: 573, z: 356 }, to: { x: -654, z: 250 } },
  // 4. railway station → Cathedral Square
  { id: 'station-cathedral', from: { x: 2097, z: -633 }, to: { x: 271, z: 1217 } },
  // 5. panel district → Kyivska street bridge (the bridge centre from drive.json)
  { id: 'panel-bridge', from: { x: -654, z: 250 }, to: { x: -167, z: 467 } },
];

interface Point {
  x: number;
  z: number;
}

interface Pose extends Point {
  y: number;
  yaw: number;
  speed: number;
}

interface Settings {
  packageDir: string;
  distDir: string;
  port: number;
  /** effective per-route timeout, s */
  seconds: number;
  headed: boolean;
  reportPath: string;
  screenshotDir: string;
}

interface RoutePlan {
  id: string;
  from: Point;
  to: Point;
  points: Point[];
  /** planned path length along the graph, m */
  pathM: number;
  skipped: boolean;
  reason: string | null;
}

interface StuckInfo {
  x: number;
  z: number;
  speed: number;
  /** real displacement from the stall anchor, m */
  movedM: number;
  /** length of the stall window, s */
  windowS: number;
}

interface DriveResult {
  completed: boolean;
  reached: number;
  seconds: number;
  stuck: boolean;
  stuckAt: StuckInfo | null;
  endPose: Pose;
}

interface FrameData {
  deltas: number[];
  distanceM: number;
}

interface RouteReport {
  route: string;
  status: 'completed' | 'stuck' | 'timeout' | 'skipped';
  points: number;
  completed: boolean;
  /** reached targets / drivable targets, 0…1 */
  progress: number;
  reached: number;
  seconds: number;
  distanceM: number;
  /** planned route length along the road graph, km; null when skipped */
  pathKm: number | null;
  p50: number;
  p95: number;
  max: number;
  frames: number;
  stuck: boolean;
  stuckAt: StuckInfo | null;
  errors: string[];
  screenshot: string | null;
  reason?: string | null;
  start: { x: number; z: number; yaw: number };
  end: Pose | null;
  stats: BellStats | null;
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.bin': 'application/octet-stream',
};

function expandHome(path: string): string {
  if (path === '~') return homedir();
  if (path.startsWith('~/')) return resolve(homedir(), path.slice(2));
  return path;
}

/** Relative CLI paths are relative to the repo root, not to the caller's cwd. */
function fromRoot(path: string): string {
  const expanded = expandHome(path);
  return isAbsolute(expanded) ? expanded : resolve(ROOT, expanded);
}

function argValue(argv: string[], name: string): string | null {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? (argv[i + 1] ?? null) : null;
}

function parseSettings(argv: string[]): Settings {
  const flags = new Set(['headed']);
  const values = new Set(['package', 'dist', 'port', 'seconds', 'json', 'out']);
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]!;
    if (!token.startsWith('--')) throw new Error(`unexpected argument: ${token}`);
    const name = token.slice(2);
    if (flags.has(name)) continue;
    if (!values.has(name)) throw new Error(`unknown argument: ${token}`);
    const next = argv[++i];
    if (next === undefined || next.startsWith('--')) throw new Error(`${token} needs a value`);
  }

  const headed = argv.includes('--headed');
  if (headed && !process.env.DISPLAY) {
    throw new Error(
      '--headed потребує графічну сесію: змінна $DISPLAY порожня. ' +
        'Запустіть з DISPLAY=:0 або без --headed (тоді Chrome іде headless з GPU).',
    );
  }

  const packageArg = argValue(argv, 'package');
  const packageDir = packageArg
    ? fromRoot(packageArg)
    : existsSync(DEFAULT_PACKAGE)
      ? DEFAULT_PACKAGE
      : FALLBACK_PACKAGE;
  const port = Number(argValue(argv, 'port') ?? DEFAULT_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('--port must be an integer in 1..65535');
  }
  const secondsRaw = Number(argValue(argv, 'seconds') ?? 0);
  if (!Number.isFinite(secondsRaw) || secondsRaw < 0 || secondsRaw > ROUTE_TIMEOUT_S) {
    throw new Error(
      `--seconds must be 0 (the default ${ROUTE_TIMEOUT_S} s) or 1..${ROUTE_TIMEOUT_S}`,
    );
  }
  const reportPath = fromRoot(argValue(argv, 'json') ?? DEFAULT_REPORT);
  const outArg = argValue(argv, 'out');
  return {
    packageDir,
    distDir: fromRoot(argValue(argv, 'dist') ?? 'dist'),
    port,
    seconds: secondsRaw === 0 ? ROUTE_TIMEOUT_S : secondsRaw,
    headed,
    reportPath,
    screenshotDir: outArg ? fromRoot(outArg) : dirname(reportPath),
  };
}

const distance2D = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);

function lineLength(points: readonly Point[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += distance2D(points[i - 1]!, points[i]!);
  return total;
}

interface Road {
  kind: string;
  points: Point[];
}

interface GraphEdge {
  a: number;
  b: number;
  length: number;
}

interface RouteGraph {
  nodes: Point[];
  /** every undirected connection exactly once (adjacency stores both directions) */
  edges: GraphEdge[];
  adjacency: Array<Array<{ to: number; weight: number }>>;
  keys: Set<string>;
  /** node ids by GRAPH_NODE_M cell, for the 6 m merge and the 12 m loose-end search */
  cells: Map<string, number[]>;
}

interface SnapResult {
  id: number | null;
  distance: number;
}

/**
 * Reads `drive.json` `roads` ([kind, [[x,z], ...]][]) into raw OSM polylines. A package built
 * before the roads export has no usable field; the caller skips the routes with a reason.
 */
function readRoads(packageDir: string): Road[] {
  const file = resolve(packageDir, 'drive.json');
  if (!existsSync(file)) throw new Error(`немає ${file}: вкажіть --package з пакетом Охтирки`);
  const raw = JSON.parse(readFileSync(file, 'utf8')) as { roads?: unknown };
  if (!Array.isArray(raw.roads)) return [];
  const roads: Road[] = [];
  for (const row of raw.roads) {
    if (!Array.isArray(row) || row.length < 2) continue;
    const kind = row[0];
    const source = row[1];
    if (typeof kind !== 'string' || !Array.isArray(source)) continue;
    const points: Point[] = [];
    for (const item of source) {
      if (!Array.isArray(item) || item.length < 2) continue;
      const x = item[0];
      const z = item[1];
      if (typeof x !== 'number' || typeof z !== 'number') continue;
      if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
      points.push({ x, z });
    }
    if (points.length < 2 || lineLength(points) < 1) continue;
    roads.push({ kind, points });
  }
  return roads;
}

const cellKey = (x: number, z: number): string =>
  `${Math.floor(x / GRAPH_NODE_M)},${Math.floor(z / GRAPH_NODE_M)}`;

/** Nodes in the grid cells around `point`; callers still check the exact distance. */
function nearbyNodeIds(graph: RouteGraph, point: Point, radius: number): number[] {
  const span = Math.ceil(radius / GRAPH_NODE_M);
  const cx = Math.floor(point.x / GRAPH_NODE_M);
  const cz = Math.floor(point.z / GRAPH_NODE_M);
  const out: number[] = [];
  for (let ix = cx - span; ix <= cx + span; ix++) {
    for (let iz = cz - span; iz <= cz + span; iz++) {
      const bucket = graph.cells.get(`${ix},${iz}`);
      if (bucket) out.push(...bucket);
    }
  }
  return out;
}

/** Reuses a node within `tolerance`, otherwise creates one and files it in the grid. */
function addGraphNode(graph: RouteGraph, point: Point, tolerance: number): number {
  let best: number | null = null;
  let bestDistance = tolerance + 1e-9;
  for (const id of nearbyNodeIds(graph, point, tolerance)) {
    const distance = distance2D(graph.nodes[id]!, point);
    if (distance <= bestDistance) {
      best = id;
      bestDistance = distance;
    }
  }
  if (best !== null) return best;
  const id = graph.nodes.length;
  graph.nodes.push({ x: point.x, z: point.z });
  graph.adjacency.push([]);
  const key = cellKey(point.x, point.z);
  const bucket = graph.cells.get(key);
  if (bucket) bucket.push(id);
  else graph.cells.set(key, [id]);
  return id;
}

function addGraphEdge(graph: RouteGraph, a: number, b: number): void {
  if (a === b) return;
  const key = a < b ? `${a}:${b}` : `${b}:${a}`;
  if (graph.keys.has(key)) return;
  const length = distance2D(graph.nodes[a]!, graph.nodes[b]!);
  if (length < 1e-3) return;
  graph.keys.add(key);
  graph.edges.push({ a, b, length });
  graph.adjacency[a]!.push({ to: b, weight: length });
  graph.adjacency[b]!.push({ to: a, weight: length });
}

/** Road vertices merge within 6 m; loose ends of different roads join within 12 m. */
function buildGraph(roads: readonly Road[]): RouteGraph {
  const graph: RouteGraph = {
    nodes: [],
    edges: [],
    adjacency: [],
    keys: new Set(),
    cells: new Map(),
  };
  const roadNodes: number[][] = [];
  for (const road of roads) {
    const ids: number[] = [];
    for (const point of road.points) {
      const id = addGraphNode(graph, point, GRAPH_NODE_M);
      if (ids[ids.length - 1] !== id) ids.push(id);
    }
    if (ids.length < 2) continue;
    for (let i = 1; i < ids.length; i++) addGraphEdge(graph, ids[i - 1]!, ids[i]!);
    roadNodes.push(ids);
  }
  // Shared OSM vertices already connect most ways; loose ends cover splits and T junctions.
  for (const ids of roadNodes) {
    const own = new Set(ids);
    for (const end of [ids[0]!, ids[ids.length - 1]!]) {
      for (const other of nearbyNodeIds(graph, graph.nodes[end]!, GRAPH_CONNECT_M)) {
        if (own.has(other)) continue;
        if (distance2D(graph.nodes[end]!, graph.nodes[other]!) > GRAPH_CONNECT_M + 1e-9) continue;
        addGraphEdge(graph, end, other);
      }
    }
  }
  return graph;
}

/** Closest point on segment a→b, used for snapping and for path simplification. */
function pointSegmentDistance(point: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const length2 = dx * dx + dz * dz;
  if (length2 < 1e-9) return distance2D(point, a);
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.z - a.z) * dz) / length2));
  return Math.hypot(point.x - (a.x + dx * t), point.z - (a.z + dz * t));
}

/** Snaps a route endpoint to the nearest graph edge, adding a temporary node on that segment. */
function snapToGraph(graph: RouteGraph, point: Point, maxDistance: number): SnapResult {
  let bestEdge: GraphEdge | null = null;
  let bestPoint = point;
  let bestDistance = Infinity;
  for (const edge of graph.edges) {
    const a = graph.nodes[edge.a]!;
    const b = graph.nodes[edge.b]!;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const length2 = dx * dx + dz * dz;
    if (length2 < 1e-9) continue;
    const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.z - a.z) * dz) / length2));
    const px = a.x + dx * t;
    const pz = a.z + dz * t;
    const distance = Math.hypot(point.x - px, point.z - pz);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestPoint = { x: px, z: pz };
      bestEdge = edge;
    }
  }
  if (!bestEdge) return { id: null, distance: Infinity };
  if (bestDistance > maxDistance) return { id: null, distance: bestDistance };
  const a = graph.nodes[bestEdge.a]!;
  const b = graph.nodes[bestEdge.b]!;
  // A projection at an existing endpoint needs no virtual node.
  if (distance2D(bestPoint, a) < 0.5) return { id: bestEdge.a, distance: bestDistance };
  if (distance2D(bestPoint, b) < 0.5) return { id: bestEdge.b, distance: bestDistance };
  const id = graph.nodes.length;
  graph.nodes.push(bestPoint);
  graph.adjacency.push([]);
  addGraphEdge(graph, id, bestEdge.a);
  addGraphEdge(graph, id, bestEdge.b);
  return { id, distance: bestDistance };
}

/** Dijkstra over the graph; returns node ids from start to goal, or null if unreachable. */
function shortestPath(graph: RouteGraph, start: number, goal: number): number[] | null {
  const count = graph.nodes.length;
  const dist = new Float64Array(count);
  dist.fill(Infinity);
  const previous = new Int32Array(count);
  previous.fill(-1);
  const heapNodes: number[] = [];
  const heapCosts: number[] = [];
  const push = (node: number, cost: number): void => {
    let index = heapNodes.length;
    heapNodes.push(node);
    heapCosts.push(cost);
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (heapCosts[parent]! <= cost) break;
      heapNodes[index] = heapNodes[parent]!;
      heapCosts[index] = heapCosts[parent]!;
      index = parent;
    }
    heapNodes[index] = node;
    heapCosts[index] = cost;
  };
  const pop = (): { node: number; cost: number } => {
    const node = heapNodes[0]!;
    const cost = heapCosts[0]!;
    const lastNode = heapNodes.pop()!;
    const lastCost = heapCosts.pop()!;
    if (heapNodes.length > 0) {
      let index = 0;
      const size = heapNodes.length;
      for (;;) {
        const left = index * 2 + 1;
        if (left >= size) break;
        const right = left + 1;
        const child = right < size && heapCosts[right]! < heapCosts[left]! ? right : left;
        if (heapCosts[child]! >= lastCost) break;
        heapNodes[index] = heapNodes[child]!;
        heapCosts[index] = heapCosts[child]!;
        index = child;
      }
      heapNodes[index] = lastNode;
      heapCosts[index] = lastCost;
    }
    return { node, cost };
  };
  dist[start] = 0;
  push(start, 0);
  while (heapNodes.length > 0) {
    const { node, cost } = pop();
    if (cost > dist[node]!) continue;
    if (node === goal) break;
    for (const edge of graph.adjacency[node]!) {
      const next = cost + edge.weight;
      if (next >= dist[edge.to]!) continue;
      dist[edge.to] = next;
      previous[edge.to] = node;
      push(edge.to, next);
    }
  }
  if (!Number.isFinite(dist[goal]!)) return null;
  const path: number[] = [];
  for (let node = goal; node !== -1; node = previous[node]!) path.push(node);
  return path.reverse();
}

/** Douglas–Peucker: keeps corners, drops the dense OSM vertices on straight stretches. */
function simplifyPath(points: readonly Point[], epsilon: number): Point[] {
  if (points.length <= 2) return points.map(point => ({ ...point }));
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: Array<[number, number]> = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [first, last] = stack.pop()!;
    if (last <= first + 1) continue;
    const a = points[first]!;
    const b = points[last]!;
    let maxDistance = -1;
    let index = -1;
    for (let i = first + 1; i < last; i++) {
      const distance = pointSegmentDistance(points[i]!, a, b);
      if (distance > maxDistance) {
        maxDistance = distance;
        index = i;
      }
    }
    if (index >= 0 && maxDistance > epsilon) {
      keep[index] = 1;
      stack.push([first, index], [index, last]);
    }
  }
  return points.filter((_, index) => keep[index] === 1).map(point => ({ x: point.x, z: point.z }));
}

/** Keeps every polyline vertex and inserts a target every `step` metres along the segments. */
function thin(points: readonly Point[], step: number): Point[] {
  if (points.length === 0) return [];
  const out: Point[] = [];
  let last = { ...points[0]! };
  out.push(last);
  for (let i = 1; i < points.length; i++) {
    const end = points[i]!;
    let dx = end.x - last.x;
    let dz = end.z - last.z;
    let distance = Math.hypot(dx, dz);
    while (distance >= step) {
      const k = step / distance;
      last = { x: last.x + dx * k, z: last.z + dz * k };
      out.push(last);
      dx = end.x - last.x;
      dz = end.z - last.z;
      distance = Math.hypot(dx, dz);
    }
    if (distance > 0.5) {
      last = { ...end };
      out.push(last);
    }
  }
  return out.filter((point, i) => i === 0 || distance2D(point, out[i - 1]!) > 0.5);
}

function skipPlan(spec: RouteSpec, reason: string): RoutePlan {
  return {
    id: spec.id,
    from: spec.from,
    to: spec.to,
    points: [],
    pathM: 0,
    skipped: true,
    reason,
  };
}

function planRoute(spec: RouteSpec, graph: RouteGraph): RoutePlan {
  if (graph.nodes.length < 2 || graph.edges.length === 0) {
    return skipPlan(spec, 'drive.json без roads: граф доріг порожній');
  }
  const start = snapToGraph(graph, spec.from, MAX_SNAP_M);
  if (start.id === null) {
    const near = Number.isFinite(start.distance) ? `, найближча ${round(start.distance, 0)} м` : '';
    return skipPlan(spec, `немає дороги біля старту (${spec.from.x}, ${spec.from.z})${near}`);
  }
  const end = snapToGraph(graph, spec.to, MAX_SNAP_M);
  if (end.id === null) {
    const near = Number.isFinite(end.distance) ? `, найближча ${round(end.distance, 0)} м` : '';
    return skipPlan(spec, `немає дороги біля фінішу (${spec.to.x}, ${spec.to.z})${near}`);
  }
  const ids = shortestPath(graph, start.id, end.id);
  if (!ids || ids.length < 2) {
    return skipPlan(
      spec,
      `немає шляху між (${spec.from.x}, ${spec.from.z}) і (${spec.to.x}, ${spec.to.z})`,
    );
  }
  const raw = ids.map(id => ({ ...graph.nodes[id]! }));
  const points = thin(simplifyPath(raw, SIMPLIFY_M), THIN_STEP_M);
  if (points.length < 2) {
    return skipPlan(spec, 'маршрут коротший за один крок');
  }
  return {
    id: spec.id,
    from: spec.from,
    to: spec.to,
    points,
    pathM: lineLength(raw),
    skipped: false,
    reason: null,
  };
}

function headingTo(points: readonly Point[]): number {
  const first = points[0]!;
  const next = points.slice(1).find(point => distance2D(point, first) >= 5) ?? points[1]!;
  return Math.atan2(-(next.x - first.x), -(next.z - first.z));
}

function isFile(path: string): boolean {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

/** Maps a URL path onto a file under `root`, refusing traversal and anything outside it. */
function resolveInside(root: string, relative: string): string | null {
  const full = resolve(root, relative);
  if (full !== root && !full.startsWith(root + sep)) return null;
  return full;
}

function fileResponse(path: string, cache: string): Response {
  const type = MIME[extname(path).toLowerCase()] ?? 'application/octet-stream';
  return new Response(Bun.file(path), {
    headers: { 'content-type': type, 'cache-control': cache },
  });
}

function notFound(): Response {
  return new Response('not found\n', {
    status: 404,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
}

/** Static host for `dist` + `/okhtyrka/*` from the package; unknown paths stay 404 (solo client). */
function serveCity(
  packageDir: string,
  distDir: string,
  port: number,
): { url: string; stop(): void } {
  if (!existsSync(packageDir)) throw new Error(`пакет не знайдено: ${packageDir}`);
  if (!isFile(resolve(distDir, 'index.html'))) {
    throw new Error(`немає ${resolve(distDir, 'index.html')}: спершу виконайте bun run build`);
  }
  let server: ReturnType<typeof Bun.serve>;
  try {
    server = Bun.serve({
      port,
      hostname: '127.0.0.1',
      fetch(request) {
        const url = new URL(request.url);
        let pathname: string;
        try {
          pathname = decodeURIComponent(url.pathname);
        } catch {
          return notFound();
        }
        if (pathname.includes('\0')) return notFound();

        if (pathname === '/') return fileResponse(resolve(distDir, 'index.html'), 'no-cache');
        if (pathname.startsWith('/okhtyrka/')) {
          const file = resolveInside(packageDir, pathname.slice('/okhtyrka/'.length));
          return file && isFile(file) ? fileResponse(file, 'no-store') : notFound();
        }
        const cache = pathname.startsWith('/assets/')
          ? 'public, max-age=31536000, immutable'
          : 'no-cache';
        const file = resolveInside(distDir, `.${pathname}`);
        return file && isFile(file) ? fileResponse(file, cache) : notFound();
      },
    });
  } catch (error) {
    const text = error instanceof Error ? error.message : String(error);
    if (/EADDRINUSE|address already in use/i.test(text)) {
      throw new Error(`порт ${port} зайнятий: зупиніть інший сервер або передайте --port`);
    }
    throw error;
  }
  return {
    url: `http://127.0.0.1:${server.port}`,
    stop: () => void server.stop(true),
  };
}

/** Headless keeps the real GPU by default (`--enable-gpu --use-angle=gl`), like city-bench. */
async function launchRoutesChrome(headed: boolean): Promise<Browser> {
  if (!existsSync(CHROME_PATH)) throw new Error(`Chrome не знайдено: ${CHROME_PATH}`);
  const args = [
    '--no-sandbox',
    '--ignore-gpu-blocklist',
    '--hide-scrollbars',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--disable-features=CalculateNativeWinOcclusion',
    '--window-size=1280,800',
  ];
  if (!headed) args.push('--enable-gpu', '--use-angle=gl');
  return chromium.launch({
    executablePath: CHROME_PATH,
    headless: !headed,
    args,
    timeout: 30_000,
  });
}

interface RendererInfo {
  renderer: string;
  vendor: string;
  software: boolean;
}

async function readRenderer(page: Page): Promise<RendererInfo> {
  const info = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    if (!gl) return { renderer: 'no-webgl', vendor: '' };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(
      ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    );
    const vendor = String(
      ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
    );
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return { renderer, vendor };
  });
  return {
    ...info,
    software: /swiftshader|llvmpipe|software/i.test(info.renderer),
  };
}

function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const index = (sorted.length - 1) * p;
  const low = Math.floor(index);
  const high = Math.ceil(index);
  const a = sorted[low]!;
  const b = sorted[high]!;
  return a + (b - a) * (index - low);
}

const round = (value: number, digits = 2): number => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolvePromise, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label}: таймаут ${ms} мс`)), ms);
    promise.then(
      value => {
        clearTimeout(timer);
        resolvePromise(value);
      },
      error => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** Starts a page-side rAF recorder: frame deltas plus the driven distance, read at route end. */
async function startFrameRecorder(page: Page): Promise<void> {
  await page.evaluate(() => {
    const bell = window.__bell!;
    const pose = bell.drive!.pose();
    const state = {
      running: true,
      deltas: [] as number[],
      distanceM: 0,
      lastX: pose.x,
      lastZ: pose.z,
      prevNow: null as number | null,
    };
    (window as unknown as { __cityRouteFrames?: typeof state }).__cityRouteFrames = state;
    const tick = (now: number): void => {
      if (!state.running) return;
      if (state.prevNow !== null) state.deltas.push(now - state.prevNow);
      state.prevNow = now;
      const next = bell.drive!.pose();
      state.distanceM += Math.hypot(next.x - state.lastX, next.z - state.lastZ);
      state.lastX = next.x;
      state.lastZ = next.z;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

/** Stops the recorder, releases W/A/D and returns the frames collected so far. */
async function stopRoute(page: Page): Promise<FrameData> {
  return page.evaluate(() => {
    const state = (
      window as unknown as {
        __cityRouteFrames?: {
          running: boolean;
          deltas: number[];
          distanceM: number;
        };
      }
    ).__cityRouteFrames;
    if (state) state.running = false;
    const send = (code: 'KeyW' | 'KeyA' | 'KeyD', down: boolean): void => {
      const event = new KeyboardEvent(down ? 'keydown' : 'keyup', {
        code,
        key: code === 'KeyW' ? 'w' : code === 'KeyA' ? 'a' : 'd',
        bubbles: true,
        cancelable: true,
      });
      Object.defineProperty(event, '__bench', { value: true });
      window.dispatchEvent(event);
    };
    for (const code of ['KeyW', 'KeyA', 'KeyD'] as const) send(code, false);
    return state
      ? { deltas: state.deltas, distanceM: state.distanceM }
      : { deltas: [], distanceM: 0 };
  });
}

/**
 * Pure pursuit on the planned targets, one control step per ~100 ms. Keys are re-sent on every
 * step: a window `blur` clears the game's key set, and only marked synthetic events reach it.
 */
async function driveLoop(
  page: Page,
  points: readonly Point[],
  timeoutMs: number,
): Promise<DriveResult> {
  const startedAt = Date.now();
  let index = 1;
  let stuckSince: number | null = null;
  let anchor: Point | null = null;
  let anchorAt = startedAt;
  let lastFrame: number | null = null;
  let lastTickAt = startedAt;
  let keys = { w: true, a: false, d: false };
  for (;;) {
    const sample = await page.evaluate(({ w, a, d }: { w: boolean; a: boolean; d: boolean }) => {
      const send = (code: 'KeyW' | 'KeyA' | 'KeyD', down: boolean): void => {
        const event = new KeyboardEvent(down ? 'keydown' : 'keyup', {
          code,
          key: code === 'KeyW' ? 'w' : code === 'KeyA' ? 'a' : 'd',
          bubbles: true,
          cancelable: true,
        });
        Object.defineProperty(event, '__bench', { value: true });
        window.dispatchEvent(event);
      };
      send('KeyW', w);
      send('KeyA', a);
      send('KeyD', d);
      const recorder = (window as unknown as { __cityRouteFrames?: { deltas: number[] } })
        .__cityRouteFrames;
      return {
        pose: window.__bell!.drive!.pose(),
        frame: recorder ? recorder.deltas.length : null,
      };
    }, keys);
    const pose = sample.pose;
    const now = Date.now();
    const stalled = sample.frame !== null && sample.frame === lastFrame;
    lastFrame = sample.frame;
    if (stalled) {
      // No simulation step since the previous tick (a tile import): freeze both stall windows.
      const paused = now - lastTickAt;
      anchorAt += paused;
      if (stuckSince !== null) stuckSince += paused;
    } else {
      if (!anchor) {
        anchor = { x: pose.x, z: pose.z };
        anchorAt = now;
      }
      if (distance2D(pose, anchor) > STUCK_MOVE_M) {
        anchor = { x: pose.x, z: pose.z };
        anchorAt = now;
      }
    }
    lastTickAt = now;
    const stuckInfo = (movedM: number, windowS: number): StuckInfo => ({
      x: pose.x,
      z: pose.z,
      speed: pose.speed,
      movedM: round(movedM, 2),
      windowS: round(windowS, 1),
    });
    while (index < points.length && distance2D(pose, points[index]!) <= TARGET_RADIUS_M) {
      index++;
    }
    if (index >= points.length) {
      return {
        completed: true,
        reached: index,
        seconds: (now - startedAt) / 1000,
        stuck: false,
        stuckAt: null,
        endPose: pose,
      };
    }
    const target = points[index]!;
    const desired = Math.atan2(-(target.x - pose.x), -(target.z - pose.z));
    const error = Math.atan2(Math.sin(desired - pose.yaw), Math.cos(desired - pose.yaw));
    keys = { w: true, a: error > 0.04, d: error < -0.04 };
    if (!stalled) {
      if (Math.abs(pose.speed) < STUCK_SPEED_MPS) {
        if (stuckSince === null) stuckSince = now;
        else if (now - stuckSince >= STUCK_SECONDS * 1000) {
          return {
            completed: false,
            reached: index,
            seconds: (now - startedAt) / 1000,
            stuck: true,
            stuckAt: stuckInfo(anchor ? distance2D(pose, anchor) : 0, (now - stuckSince) / 1000),
            endPose: pose,
          };
        }
      } else {
        stuckSince = null;
      }
      // The speedometer can stay near 6 km/h against a wall; real displacement is the truth.
      if (now - anchorAt >= STUCK_SECONDS * 1000) {
        return {
          completed: false,
          reached: index,
          seconds: (now - startedAt) / 1000,
          stuck: true,
          stuckAt: stuckInfo(anchor ? distance2D(pose, anchor) : 0, (now - anchorAt) / 1000),
          endPose: pose,
        };
      }
    }
    if (now - startedAt >= timeoutMs) {
      return {
        completed: false,
        reached: index,
        seconds: (now - startedAt) / 1000,
        stuck: false,
        stuckAt: null,
        endPose: pose,
      };
    }
    await Bun.sleep(CONTROL_MS);
  }
}

async function runRoute(
  page: Page,
  plan: RoutePlan,
  settings: Settings,
  errorsBefore: number,
  screenshotDir: string,
): Promise<RouteReport> {
  const first = plan.points[0]!;
  const yaw = headingTo(plan.points);
  await page.evaluate(
    ({ x, z, yaw: nextYaw }: { x: number; z: number; yaw: number }) =>
      window.__bell!.drive!.place(x, z, nextYaw),
    { x: first.x, z: first.z, yaw },
  );
  // Wait for the tile streamer around the start, then let the frame settle.
  await page
    .waitForFunction(
      () => {
        const tiles = window.__bell?.stats().tiles;
        return !tiles || tiles.deferred === 0;
      },
      null,
      { timeout: STREAM_READY_TIMEOUT_MS, polling: 250 },
    )
    .catch(() => undefined);
  await page.waitForTimeout(SETTLE_MS);

  await startFrameRecorder(page);
  let result: DriveResult | null = null;
  let frames: FrameData = { deltas: [], distanceM: 0 };
  try {
    result = await driveLoop(page, plan.points, settings.seconds * 1000);
  } finally {
    frames = await stopRoute(page).catch(() => frames);
  }
  if (!result) throw new Error(`маршрут ${plan.id} не завершився`);

  const runtimeErrors = await page
    .evaluate(from => window.__bell!.errors.slice(from), errorsBefore)
    .catch(() => [] as string[]);
  const stats = await page.evaluate(() => window.__bell!.stats()).catch(() => null);
  await page.waitForTimeout(200);
  const screenshot = resolve(screenshotDir, `${plan.id}.png`);
  await page.screenshot({ path: screenshot });

  const sorted = [...frames.deltas].sort((a, b) => a - b);
  const status = result.completed ? 'completed' : result.stuck ? 'stuck' : 'timeout';
  const progress =
    result.completed || plan.points.length <= 1
      ? 1
      : Math.min(1, Math.max(0, (result.reached - 1) / (plan.points.length - 1)));
  return {
    route: plan.id,
    status,
    points: plan.points.length,
    completed: result.completed,
    progress: round(progress, 3),
    reached: result.reached,
    seconds: round(result.seconds, 1),
    distanceM: round(frames.distanceM, 1),
    pathKm: round(plan.pathM / 1000, 2),
    p50: round(percentile(sorted, 0.5)),
    p95: round(percentile(sorted, 0.95)),
    max: round(sorted.at(-1) ?? 0),
    frames: frames.deltas.length,
    stuck: result.stuck,
    stuckAt: result.stuckAt,
    errors: runtimeErrors,
    screenshot,
    start: { x: round(first.x, 1), z: round(first.z, 1), yaw: round(yaw, 3) },
    end: result.endPose,
    stats,
  };
}

function skippedReport(plan: RoutePlan): RouteReport {
  return {
    route: plan.id,
    status: 'skipped',
    points: 0,
    completed: false,
    progress: 0,
    reached: 0,
    seconds: 0,
    distanceM: 0,
    pathKm: null,
    p50: 0,
    p95: 0,
    max: 0,
    frames: 0,
    stuck: false,
    stuckAt: null,
    errors: [],
    screenshot: null,
    reason: plan.reason,
    start: { x: 0, z: 0, yaw: 0 },
    end: null,
    stats: null,
  };
}

function printTable(routes: readonly RouteReport[]): void {
  const header = [
    'route',
    'status',
    'points',
    'progress',
    'seconds',
    'km',
    'planKm',
    'p50',
    'p95',
    'max',
    'stuck',
    'err',
    'shot',
  ];
  const rows = routes.map(run => [
    run.route,
    run.status,
    String(run.points),
    `${Math.round(run.progress * 100)}%`,
    run.seconds.toFixed(1),
    (run.distanceM / 1000).toFixed(2),
    run.pathKm === null ? '-' : run.pathKm.toFixed(2),
    run.p50.toFixed(1),
    run.p95.toFixed(1),
    run.max.toFixed(1),
    run.stuck ? 'yes' : '-',
    String(run.errors.length),
    run.screenshot ? `${run.route}.png` : '-',
  ]);
  const widths = header.map((title, i) =>
    Math.max(title.length, ...rows.map(row => row[i]!.length)),
  );
  const line = (cells: readonly string[]): string =>
    cells.map((cell, i) => cell.padEnd(widths[i]!)).join('  ');
  console.log(line(header));
  for (const row of rows) console.log(line(row));
}

async function main(): Promise<void> {
  const settings = parseSettings(process.argv.slice(2));
  const roads = readRoads(settings.packageDir);
  const graph = buildGraph(roads);
  const graphInfo = { nodes: graph.nodes.length, edges: graph.edges.length };
  const plans = ROUTES.map(spec => planRoute(spec, graph));
  console.log(`package: ${settings.packageDir}`);
  console.log(`dist:    ${settings.distDir}`);
  console.log(
    `timeout: ${settings.seconds} s, headed: ${settings.headed ? 'yes' : 'no'}, ` +
      `routes: ${plans.length}`,
  );
  console.log(`roads: ${roads.length}, graph: ${graphInfo.nodes} nodes, ${graphInfo.edges} edges`);
  if (roads.length === 0) {
    console.log('drive.json без roads: маршрути пропущено, потрібен пакет з експортом driveRoads');
  }
  for (const plan of plans) {
    if (plan.skipped) {
      console.log(`plan ${plan.id}: skipped — ${plan.reason}`);
    } else {
      console.log(
        `plan ${plan.id}: ${plan.points.length} targets, ` + `${(plan.pathM / 1000).toFixed(2)} km`,
      );
    }
  }

  const host = serveCity(settings.packageDir, settings.distDir, settings.port);
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  let browser: Browser | null = null;
  try {
    browser = await launchRoutesChrome(settings.headed);
    const page = await browser.newPage({ viewport: VIEWPORT });
    await page.bringToFront();
    page.on('pageerror', error => pageErrors.push(`pageerror: ${error.message}`));
    page.on('console', message => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    await page.addInitScript(() => {
      try {
        localStorage.setItem('bell-help-seen', '1');
      } catch {
        // storage unavailable: the help overlay is harmless in shots
      }
      // The desktop can be shared with other agents typing into the focused window. Only key
      // events the route runner marks for itself may reach the game, so W stays held and nothing
      // else steers.
      const guard = (event: Event): void => {
        if (!(event as KeyboardEvent & { __bench?: boolean }).__bench) {
          event.stopImmediatePropagation();
        }
      };
      window.addEventListener('keydown', guard, true);
      window.addEventListener('keyup', guard, true);
    });

    const url = `${host.url}/drive?quality=high`;
    const loadStart = loadavg().map(value => round(value, 2));
    const started = Date.now();
    const readyDeadline = started + READY_TIMEOUT_MS;
    const readyLeft = (): number => Math.max(1, readyDeadline - Date.now());
    await page.goto(url, { waitUntil: 'commit', timeout: READY_TIMEOUT_MS });
    await page.waitForFunction(() => window.__bell !== undefined, undefined, {
      timeout: readyLeft(),
      polling: 100,
    });
    await withTimeout(
      page.evaluate(() => window.__bell!.ready),
      readyLeft(),
      'ready',
    );
    const readyMs = Date.now() - started;
    await withTimeout(
      page.evaluate(() => window.__bell!.worldComplete),
      WORLD_COMPLETE_TIMEOUT_MS,
      'worldComplete',
    );
    const worldCompleteMs = Date.now() - started;
    await page.waitForFunction(() => window.__bell?.drive !== undefined, undefined, {
      timeout: DRIVE_READY_TIMEOUT_MS,
      polling: 100,
    });
    const renderer = await readRenderer(page);
    await page.addStyleTag({ content: '#bell-quality,#bell-fps{display:none}' });
    await page.bringToFront();
    console.log(`ready: ${readyMs} ms, world: ${worldCompleteMs} ms`);
    console.log(
      `renderer: ${renderer.renderer} (${renderer.software ? 'software' : 'GPU'})` +
        `${settings.headed ? '' : ' [headless]'}`,
    );

    mkdirSync(settings.screenshotDir, { recursive: true });
    const routes: RouteReport[] = [];
    for (const plan of plans) {
      if (plan.skipped) {
        const report = skippedReport(plan);
        routes.push(report);
        console.log(`route ${plan.id}: skipped — ${plan.reason}`);
        continue;
      }
      process.stdout.write(`route ${plan.id}… `);
      const errorsBefore = await page.evaluate(() => window.__bell!.errors.length);
      const report = await runRoute(page, plan, settings, errorsBefore, settings.screenshotDir);
      routes.push(report);
      console.log(
        `${report.status}, ${report.seconds.toFixed(1)} s, ${report.distanceM.toFixed(0)} m, ` +
          `p95 ${report.p95} ms, ${report.errors.length} errors`,
      );
    }

    const report = {
      generatedAt: new Date().toISOString(),
      url,
      package: settings.packageDir,
      dist: settings.distDir,
      chrome: {
        headed: settings.headed,
        version: browser.version(),
        renderer: renderer.renderer,
        vendor: renderer.vendor,
        software: renderer.software,
      },
      host: {
        platform: platform(),
        release: release(),
        arch: arch(),
        cpu: cpus()[0]?.model ?? 'unknown',
        cores: cpus().length,
        memoryGiB: round(totalmem() / 1024 ** 3, 1),
      },
      loadAverage: { start: loadStart, end: loadavg().map(value => round(value, 2)) },
      load: { readyMs, worldCompleteMs },
      routeTimeoutS: settings.seconds,
      graph: graphInfo,
      roads: roads.length,
      routes,
      pageErrors,
      consoleErrors,
    };
    mkdirSync(dirname(settings.reportPath), { recursive: true });
    writeFileSync(settings.reportPath, `${JSON.stringify(report, null, 2)}\n`);
    console.log('');
    printTable(routes);
    console.log('');
    console.log(`report: ${settings.reportPath}`);
    console.log(`shots:  ${settings.screenshotDir}`);
  } finally {
    await browser?.close().catch(() => undefined);
    host.stop();
  }
}

if (import.meta.main) {
  main().then(
    () => process.exit(0),
    error => {
      console.error(error instanceof Error ? error.message : error);
      process.exit(1);
    },
  );
}
