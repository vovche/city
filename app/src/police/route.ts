// The way by road to the police station, and a driver along it. Pure.
import { createLine, headingAt, smoothAt, type Line, type Point } from './smooth-way';

export type { Point };

/** A road of drive.json: [kind, [[x, z], …]]. */
export type RoadRow = readonly [string, readonly (readonly number[])[]];

const DRIVABLE =
  /^(trunk|primary|secondary|tertiary|unclassified|residential|living_street|service)/;
const GRID_M = 0.5;
/** A long way is shortened to this much at its start and at its end, m. */
export const SHOWN_M = 150;
/** A car keeps right of the middle of the road, m. */
export const LANE_M = 1.8;
/** A place to leave the road from is looked for this far from the goal, m. */
const LEAD_FROM_M = 90;
/** Most places tried: every try walks a line through the colliders. */
const LEAD_TRIES = 30;

interface Node extends Point {
  next: { to: number; m: number }[];
}

const built = new WeakMap<readonly RoadRow[], Node[]>();

function buildNodes(roads: readonly RoadRow[]): Node[] {
  const cached = built.get(roads);
  if (cached) return cached;
  const nodes: Node[] = [];
  const known = new Map<string, number>();
  const at = (x: number, z: number): number => {
    const key = `${Math.round(x / GRID_M)},${Math.round(z / GRID_M)}`;
    let index = known.get(key);
    if (index === undefined) {
      index = nodes.push({ x, z, next: [] }) - 1;
      known.set(key, index);
    }
    return index;
  };
  for (const [kind, points] of roads) {
    if (!DRIVABLE.test(kind)) continue;
    let last: number | null = null;
    for (const [x, z] of points) {
      const index = at(x!, z!);
      if (last !== null && last !== index) {
        const m = Math.hypot(nodes[index]!.x - nodes[last]!.x, nodes[index]!.z - nodes[last]!.z);
        nodes[index]!.next.push({ to: last, m });
        nodes[last]!.next.push({ to: index, m });
      }
      last = index;
    }
  }
  built.set(roads, nodes);
  return nodes;
}

/** Shortest way by road; null when the two points are not connected. */
export function routeBetween(
  roads: readonly RoadRow[],
  from: Point,
  to: Point,
  /** The way should end where the rest can be walked straight; the nearest place without one. */
  leads?: (end: Point) => boolean,
): Point[] | null {
  const nodes = buildNodes(roads);
  if (nodes.length === 0) return null;
  const nearest = (p: Point, among: (i: number) => boolean): number => {
    let best = -1;
    let least = Infinity;
    nodes.forEach((node, i) => {
      const far = Math.hypot(node.x - p.x, node.z - p.z);
      if (far < least && among(i)) [best, least] = [i, far];
    });
    return best;
  };
  const start = nearest(from, () => true);
  // Dijkstra with a binary heap of [distance, node].
  const distance = new Array<number>(nodes.length).fill(Infinity);
  const before = new Array<number>(nodes.length).fill(-1);
  const heap: [number, number][] = [[0, start]];
  distance[start] = 0;
  const swap = (a: number, b: number): void => void ([heap[a], heap[b]] = [heap[b]!, heap[a]!]);
  const pop = (): [number, number] => {
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      for (let i = 0; ;) {
        const a = i * 2 + 1;
        if (a >= heap.length) break;
        const b = a + 1 < heap.length && heap[a + 1]![0] < heap[a]![0] ? a + 1 : a;
        if (heap[b]![0] >= heap[i]![0]) break;
        swap(i, b);
        i = b;
      }
    }
    return top;
  };
  while (heap.length > 0) {
    const [d, i] = pop();
    if (d > distance[i]!) continue;
    for (const { to: j, m } of nodes[i]!.next) {
      if (d + m >= distance[j]!) continue;
      distance[j] = d + m;
      before[j] = i;
      heap.push([d + m, j]);
      for (let c = heap.length - 1; c > 0;) {
        const p = (c - 1) >> 1;
        if (heap[p]![0] <= heap[c]![0]) break;
        swap(p, c);
        c = p;
      }
    }
  }
  // The reachable point nearest to the goal: yards without a road connection end there.
  const reachable = (i: number): boolean => distance[i]! < Infinity;
  let end = -1;
  if (leads) {
    const far = (i: number): number => Math.hypot(nodes[i]!.x - to.x, nodes[i]!.z - to.z);
    const near: number[] = [];
    for (let i = 0; i < nodes.length; i++) if (reachable(i) && far(i) <= LEAD_FROM_M) near.push(i);
    near.sort((a, b) => far(a) - far(b));
    end = near.slice(0, LEAD_TRIES).find(i => leads(nodes[i]!)) ?? -1;
  }
  if (end < 0) end = nearest(to, reachable);
  const way: Point[] = [];
  for (let i = end; i >= 0; i = before[i]!) way.push({ x: nodes[i]!.x, z: nodes[i]!.z });
  return way.reverse();
}

export function lengthOf(way: readonly Point[]): number {
  let total = 0;
  for (let i = 1; i < way.length; i++)
    total += Math.hypot(way[i]!.x - way[i - 1]!.x, way[i]!.z - way[i - 1]!.z);
  return total;
}

/** The point `m` metres along the way. */
export function alongWay(way: readonly Point[], m: number): Point {
  let left = Math.max(0, m);
  for (let i = 1; i < way.length; i++) {
    const a = way[i - 1]!;
    const b = way[i]!;
    const step = Math.hypot(b.x - a.x, b.z - a.z);
    if (left <= step && step > 0) {
      const share = left / step;
      return { x: a.x + (b.x - a.x) * share, z: a.z + (b.z - a.z) * share };
    }
    left -= step;
  }
  return way[way.length - 1]!;
}

const lines = new WeakMap<readonly Point[], Line>();

/** The way measured once, for the rounded driving of smooth-way.ts. */
export function lineOf(way: readonly Point[]): Line {
  let line = lines.get(way);
  if (!line) lines.set(way, (line = createLine(way)));
  return line;
}

/** A car `m` metres along the way: in the right lane, nose ahead, corners rounded. */
export function lanePose(way: readonly Point[], m: number): Point & { yaw: number } {
  const line = lineOf(way);
  const yaw = headingAt(line, m) ?? 0;
  const at = smoothAt(line, m);
  return { x: at.x + Math.cos(yaw) * LANE_M, z: at.z - Math.sin(yaw) * LANE_M, yaw };
}

/** The stretches of the way that are shown, as [from, to] in metres along it. */
export function shownStretches(totalM: number): [number, number][] {
  if (totalM <= SHOWN_M * 2) return [[0, totalM]];
  return [
    [0, SHOWN_M],
    [totalM - SHOWN_M, totalM],
  ];
}
