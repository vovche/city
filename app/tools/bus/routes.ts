// Writes src/bus/routes.json from the streets of drive.json (needs the downloaded map):
//   bun tools/bus/routes.ts
// Each route goes out and back along the right-hand lane, one-way streets respected.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { stopLimitProblems } from '../../src/bus/limits';
import type { BusNetwork, BusRoute, BusStop, RouteStop } from '../../src/bus/types';
import { buildTrafficGraph } from '../../src/traffic/traffic-graph';
import { ROUTES, STOPS } from './plan';
import { createLaneGraph, smoothLoop, type LanePoint } from './lanes';

const ROOT = resolve(import.meta.dirname, '../..');
const data = JSON.parse(readFileSync(resolve(ROOT, 'public/okhtyrka/drive.json'), 'utf8'));
const graph = createLaneGraph(buildTrafficGraph(data).edges);
/** Cruising speed of each kind of route, m/s. */
const CRUISE = { city: 11, intercity: 18 } as const;
/** From the lane to the sign: past the kerb of a street, m. */
const VERGE_M = 1.2;
const DRAWN_HALF_WIDTH_MAX_M = 5.5;
const BAY_M = 13;

const stops = new Map<string, BusStop>();
const routes: BusRoute[] = [];

for (const plan of ROUTES) {
  const nodes = plan.stops.map(id => graph.nearest(...STOPS[id]!.at));
  const there = plan.stops.slice(1).map((_, i) => graph.path(nodes[i]!, nodes[i + 1]!));
  const back = plan.stops
    .slice(1)
    .map((_, i) => graph.path(nodes[i + 1]!, nodes[i]!))
    .reverse();
  const legs: LanePoint[][] = [...there, ...back];
  const { points, marks } = smoothLoop(legs, CRUISE[plan.kind]);
  const order = [...plan.stops, ...plan.stops.slice(1, -1).reverse()];
  const last = plan.stops.length - 1;
  const list: RouteStop[] = order.map((id, i) => ({
    stop: id,
    // All routes start at the bus station: each has its own bay, so buses do not stand in one.
    s: Math.round((marks[i]! + (i === 0 ? routes.length * BAY_M : 0)) * 10) / 10,
    terminal: i === 0 || i === last,
    towards: STOPS[plan.stops[i < last ? last : 0]!]!.name,
  }));
  routes.push({
    id: `r${plan.number}`,
    number: plan.number,
    kind: plan.kind,
    name: plan.name,
    fare: plan.fare,
    points,
    stops: list,
  });
  plan.stops.forEach((id, i) => {
    if (stops.has(id)) return;
    const leg = i < last ? there[i]!.slice(0, 2) : there[last - 1]!.slice(-2);
    const [a, b] = leg as [LanePoint, LanePoint];
    const yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z));
    const node = i < last ? a : b;
    const out = Math.min(node.halfWidth, DRAWN_HALF_WIDTH_MAX_M) + VERGE_M;
    const { at, shelter, name, settlement, settlementKind } = STOPS[id]!;
    // The sign is on the right of the outbound lane, level with where the bus stands.
    const x = node.x + Math.cos(yaw) * out;
    const z = node.z - Math.sin(yaw) * out;
    if (Math.hypot(node.x - at[0], node.z - at[1]) > 60) console.warn(`${name}: far from plan`);
    stops.set(id, {
      id,
      name,
      settlement,
      settlementKind,
      x: Math.round(x * 10) / 10,
      z: Math.round(z * 10) / 10,
      yaw: Math.round(yaw * 1000) / 1000,
      shelter,
    });
  });
  console.log(plan.number, 'loop', Math.round(marks.at(-1)!), 'm', points.length, 'points');
}

const network: BusNetwork = { stops: [...stops.values()], routes };
const problems = stopLimitProblems(network);
if (problems.length) throw new Error(problems.join('; '));
writeFileSync(resolve(ROOT, 'src/bus/routes.json'), `${JSON.stringify(network)}\n`);
