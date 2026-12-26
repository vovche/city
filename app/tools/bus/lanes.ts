// A directed graph of street points for bus routes, and the loop a bus drives: moved into the
// right-hand lane, rounded and thinned out.
import type { RoadEdge } from '../../src/traffic/traffic-graph';

export interface LanePoint {
  x: number;
  z: number;
  lane: number;
  halfWidth: number;
  /** Speed limit of the street, m/s. */
  speed: number;
}

const STEP_M = 6;
const SMOOTH_PASSES = 3;
const THIN_M = 0.12;
const MAX_THIN_GAP_M = 40;

export function createLaneGraph(edges: readonly RoadEdge[]) {
  const nodes: LanePoint[] = [];
  const next: { to: number; length: number }[][] = [];
  const index = new Map<string, number>();
  const nodeAt = (point: LanePoint): number => {
    const key = `${Math.round(point.x * 5)},${Math.round(point.z * 5)}`;
    let i = index.get(key);
    if (i === undefined) {
      index.set(key, (i = nodes.push(point) - 1));
      next.push([]);
    }
    return i;
  };
  for (const edge of edges) {
    const { points, laneM: lane, halfWidthM: halfWidth, speedMps: speed, oneWay } = edge;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]!;
      const b = points[i]!;
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      const parts = Math.max(1, Math.ceil(length / STEP_M));
      let from = nodeAt({ x: a.x, z: a.z, lane, halfWidth, speed });
      for (let k = 1; k <= parts; k++) {
        const t = k / parts;
        const to = nodeAt({
          x: a.x + (b.x - a.x) * t,
          z: a.z + (b.z - a.z) * t,
          lane,
          halfWidth,
          speed,
        });
        next[from]!.push({ to, length: length / parts });
        if (!oneWay) next[to]!.push({ to: from, length: length / parts });
        from = to;
      }
    }
  }

  return {
    nearest(x: number, z: number): number {
      let best = 0;
      let far = Infinity;
      nodes.forEach((node, i) => {
        const d = Math.hypot(node.x - x, node.z - z);
        if (d < far && next[i]!.length > 0) [best, far] = [i, d];
      });
      return best;
    },
    /** Shortest drive between two nodes. */
    path(from: number, to: number): LanePoint[] {
      const cost = new Float64Array(nodes.length).fill(Infinity);
      const came = new Int32Array(nodes.length).fill(-1);
      const heap: [number, number][] = [[0, from]];
      cost[from] = 0;
      const pop = (): [number, number] => {
        const top = heap[0]!;
        const end = heap.pop()!;
        if (heap.length) {
          let i = 0;
          for (;;) {
            let c = i * 2 + 1;
            if (c >= heap.length) break;
            if (c + 1 < heap.length && heap[c + 1]![0] < heap[c]![0]) c++;
            if (heap[c]![0] >= end[0]) break;
            heap[i] = heap[c]!;
            i = c;
          }
          heap[i] = end;
        }
        return top;
      };
      const push = (item: [number, number]): void => {
        let i = heap.push(item) - 1;
        while (i > 0) {
          const up = (i - 1) >> 1;
          if (heap[up]![0] <= item[0]) break;
          heap[i] = heap[up]!;
          i = up;
        }
        heap[i] = item;
      };
      while (heap.length) {
        const [c, u] = pop();
        if (u === to) break;
        if (c > cost[u]!) continue;
        for (const { to: v, length } of next[u]!) {
          // Main streets are preferred: by time, not by metres.
          const n = c + length / nodes[v]!.speed;
          if (n < cost[v]!) {
            cost[v] = n;
            came[v] = u;
            push([n, v]);
          }
        }
      }
      if (came[to]! < 0) throw new Error(`no way from ${from} to ${to}`);
      const way: LanePoint[] = [];
      for (let i = to; i >= 0; i = i === from ? -1 : came[i]!) way.push(nodes[i]!);
      return way.reverse();
    },
  };
}

/** Joins the legs into one loop; `marks` are the distances of the leg starts and its length. */
export function smoothLoop(
  legs: LanePoint[][],
  cruise: number,
): { points: [number, number, number][]; marks: number[] } {
  const raw: LanePoint[] = [];
  const starts: number[] = [];
  for (const leg of legs) {
    starts.push(raw.length);
    raw.push(...leg.slice(0, -1));
  }
  const n = raw.length;
  const at = <T>(list: T[], i: number): T => list[((i % n) + n) % n]!;
  // Into the right-hand lane: right of the way (dx, dz) is (-dz, dx).
  let line = raw.map((p, i) => {
    const a = at(raw, i - 1);
    const b = at(raw, i + 1);
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    // Turning back at a terminal the ends of the step coincide: stay in the middle.
    if (length < 1) return { x: p.x, z: p.z };
    return { x: p.x - ((b.z - a.z) / length) * p.lane, z: p.z + ((b.x - a.x) / length) * p.lane };
  });
  for (let pass = 0; pass < SMOOTH_PASSES; pass++) {
    line = line.map((p, i) => ({
      x: (at(line, i - 1).x + 2 * p.x + at(line, i + 1).x) / 4,
      z: (at(line, i - 1).z + 2 * p.z + at(line, i + 1).z) / 4,
    }));
  }
  const speed = raw.map(p => Math.min(cruise, p.speed * (cruise > 12 ? 1.35 : 1)));
  const keep = [0];
  const forced = new Set(starts);
  for (let i = 1; i < n; i++) {
    const from = keep[keep.length - 1]!;
    if (i + 1 < n && !forced.has(i) && straight(line, speed, from, i + 1)) continue;
    keep.push(i);
  }
  const points = keep.map(
    i => [round(line[i]!.x), round(line[i]!.z), round(speed[i]!)] as [number, number, number],
  );
  const marks: number[] = [];
  let distance = 0;
  keep.forEach((i, k) => {
    if (k > 0)
      distance += Math.hypot(points[k]![0] - points[k - 1]![0], points[k]![1] - points[k - 1]![1]);
    if (forced.has(i)) marks.push(distance);
  });
  const end = points[points.length - 1]!;
  marks.push(distance + Math.hypot(points[0]![0] - end[0], points[0]![1] - end[1]));
  return { points, marks };
}

const round = (value: number): number => Math.round(value * 100) / 100;

/** Whether all between `a` and `b` lies on the chord and keeps the speed. */
function straight(
  line: { x: number; z: number }[],
  speed: number[],
  a: number,
  b: number,
): boolean {
  const p = line[a]!;
  const q = line[b]!;
  const length = Math.hypot(q.x - p.x, q.z - p.z);
  if (length > MAX_THIN_GAP_M || length < 1e-3) return false;
  for (let i = a + 1; i < b; i++) {
    if (speed[i] !== speed[a]) return false;
    const off = Math.abs((line[i]!.x - p.x) * (q.z - p.z) - (line[i]!.z - p.z) * (q.x - p.x));
    if (off / length > THIN_M) return false;
  }
  return true;
}
