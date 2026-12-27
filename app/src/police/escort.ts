// A short walk at either end of a patrol ride. Resolve the way only once, then
// consume it at walking pace. Distances are in horizontal metres.
import { range, type Point, type Heading, offset, local } from '../inspection/roadside';

import { DOOR_U, toLocal, toWorld } from '../site/police/plan';
import { LANE_M } from './route';

/** Carry the approach lane through the open yard gate. Off-network arrests
 * may end on another street. Leave those there for the walk or a cut. */
export function stationApproach(way: Point[]) {
  const p = way.at(-1);
  if (!p) return 0;
  const { u, v } = toLocal(p.x, p.z);
  const bay = DOOR_U - 0.59 - LANE_M;
  if (Math.abs(u - bay) > 2 || v < -28 || v > -16) return 0;
  const goal = toWorld(bay, -5.75);
  way.push(goal);
  return range(p, goal);
}

const STEP_M = 0.46;
const LIMIT = 540;
const REACH_M = 26;
const WALK_RADIUS = 0.333;
export type Free = (at: Point) => boolean;
const steps = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;

export function clearWalk(from: Point, to: Point, free: Free) {
  const count = Math.ceil(range(from, to) / 0.23);
  for (let i = 1; i <= count; i++) {
    const t = i / count;
    if (!free({ x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t })) return false;
  }
  return true;
}

/** Bounded A* with straight stretches. A failed walk is a scene cut, never a walk through a car. */
export function walkRoute(from: Point, to: Point, free: Free): Point[] | null {
  if (!free(to) || range(from, to) > REACH_M) return null;
  if (clearWalk(from, to, free)) return [to];
  type Node = Point & { previous: Node | null; cost: number; score: number; u: number; v: number };
  const queue: Node[] = [{ ...from, u: 0, v: 0, previous: null, cost: 0, score: 0 }];
  const distance = new Map<number, number>([[0, 0]]);
  const key = (u: number, v: number) => u * 512 + v;
  for (let tries = 0; tries < LIMIT && queue.length; tries++) {
    let next = 0;
    for (let i = 1; i < queue.length; i++) if (queue[i]!.score < queue[next]!.score) next = i;
    const at = queue[next]!;
    queue[next] = queue[queue.length - 1]!;
    queue.pop();
    if (at.cost > distance.get(key(at.u, at.v))!) continue;
    if (range(at, to) <= STEP_M * 1.5 && clearWalk(at, to, free)) {
      const path: Point[] = [to];
      for (let node: Node | null = at; node?.previous; node = node.previous) {
        if (!clearWalk(node.previous, path[0]!, free)) path.unshift({ x: node.x, z: node.z });
      }
      return path;
    }
    for (const [a, b] of steps) {
      const u = at.u + a,
        v = at.v + b;
      const cost = at.cost + (a && b ? Math.SQRT2 : 1) * STEP_M;
      const k = key(u, v);
      if (cost >= REACH_M || cost >= (distance.get(k) ?? Infinity) - 0.001) continue;
      const p = { x: from.x + u * STEP_M, z: from.z + v * STEP_M };
      if (!free(p) || !free({ x: (p.x + at.x) * 0.5, z: (p.z + at.z) * 0.5 })) continue;
      distance.set(k, cost);
      queue.push({ ...p, previous: at, cost, u, v, score: cost + range(p, to) });
    }
  }
  return null;
}

export function aroundCar(at: Heading, length: number, width: number, free: Free): Free {
  return p => {
    const d = local(at, p);
    return (
      (Math.abs(d.side) > width / 2 + WALK_RADIUS ||
        Math.abs(d.ahead) > length / 2 + WALK_RADIUS) &&
      free(p)
    );
  };
}

/** A clear, reachable patch of kerb ahead of the arrest. */
export function pickupPosition(
  start: Point,
  at: (m: number) => Heading,
  length: number,
  clear: (vehicle: Heading) => boolean,
  landing: (vehicle: Heading) => Point,
  free: Free,
  vehicle: { width: number; length: number },
) {
  let fallback = null;
  for (let m = 0; m <= Math.min(75, length); m += m < 24 ? 1.35 : 3) {
    const pose = at(m);
    if (range(start, pose) < 4.9 || !clear(pose)) continue;
    const door = landing(pose);
    if (!free(door)) continue;
    fallback ??= { m, way: null };
    const way = walkRoute(start, door, aroundCar(pose, vehicle.length, vehicle.width, free));
    if (way) return { m, way };
    if (m >= 24) break;
  }
  return fallback;
}

/** Walk behind the player along the same route, even when it turns around a bonnet. */
export function followSteps(from: Heading, guard: Point = offset(from, 0, -0.78)) {
  const trail: Heading[] = [{ ...guard, yaw: from.yaw }, from];
  return (pose: Heading, behind = 0.77) => {
    const last = trail[trail.length - 1]!;
    if (range(pose, last) > 0.085) trail.push({ ...pose });
    let left = behind;
    let a = pose;
    for (let i = trail.length - 1; i >= 0; i--) {
      const b = trail[i]!;
      const gap = range(a, b);
      if (gap > left) {
        trail.splice(0, i);
        return {
          x: a.x + ((b.x - a.x) * left) / gap,
          z: a.z + ((b.z - a.z) * left) / gap,
          yaw: Math.atan2(b.x - a.x, b.z - a.z),
        };
      }
      a = b;
      left -= gap;
    }
    return trail[0]!;
  };
}
