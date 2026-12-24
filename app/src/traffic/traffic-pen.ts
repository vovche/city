// The pen that draws a car's ribbon: along a lane, over a junction on a smooth curve into the next
// street, round the end of a dead-end street. Also notes the junctions ahead. Pure; allocates
// nothing after creation.
import { nextRandom, sampleRoad, type RoadSample } from './traffic-roads';
import { shiftRoom, type RoadEdge, type TrafficGraph } from './traffic-graph';
import { RIBBON_AHEAD, RIBBON_STEP_M, type Ribbon } from './traffic-ribbon';
import { CURVE, JUNCTION_SLOTS, LANE, U_TURN, junctionAt, type Route } from './traffic-route';

/** Finest step of the pen; ribbon points are measured along these chords, m. */
const PEN_STEP_M = 0.375;
/** Sideways acceleration drivers accept in a bend, m/s². */
const BEND_ACCEL_MPS2 = 2.4;
const MIN_BEND_SPEED_MPS = 3;
const U_TURN_SPEED_MPS = 3.5;
/** Crossing a more important street, m/s. */
const MINOR_CROSSING_MPS = 6.5;
/** Handle length of the turning curve as a share of the distance it spans (0.39 draws a circle). */
const CURVE_HANDLE = 0.38;
/** A turn sharper than this is announced with the indicator (sine of the angle). */
const SIGNAL_TURN_SIN = 0.42;
/** Going straight on is preferred by up to this factor. */
const STRAIGHT_BONUS = 1.6;
/** Turning almost back (a slip road beside the street) is hardly ever taken. */
const HAIRPIN_COS = -0.75;
const HAIRPIN_WEIGHT = 0.02;
/** Corners of one zone lie closer together than this on the way, m. */
const SAME_ZONE_M = 10;
const QUIET_WEIGHT = 0.04;
const BUS_SIDE_STREET_WEIGHT = 0.001;
/** Lowest rank a bus route uses (tertiary). */
export const BUS_MIN_RANK = 2;

const sample: RoadSample = { x: 0, z: 0, fx: 0, fz: 0 };

function lanePose(edge: RoadEdge, distance: number, direction: 1 | -1, out: Route): void {
  sampleRoad(edge, distance, sample);
  out.hx = sample.fx * direction;
  out.hz = sample.fz * direction;
  // Right of travel is (−hz, hx).
  out.x = sample.x - out.hz * edge.laneM;
  out.z = sample.z + out.hx * edge.laneM;
}

/** Derivative of the turning curve along one axis (0 = x, 1 = z). */
function slope(c: Float64Array, axis: number, t: number): number {
  const u = 1 - t;
  const a = c[axis]!;
  const b = c[axis + 2]!;
  const d = c[axis + 4]!;
  return 3 * u * u * (b - a) + 6 * u * t * (d - b) + 3 * t * t * (c[axis + 6]! - d);
}

/** Where a lane begins behind the turning curve. */
function laneEntry(edge: RoadEdge, direction: 1 | -1): number {
  return direction === 1 ? edge.trimStart : edge.length - edge.trimEnd;
}
function laneExit(edge: RoadEdge, direction: 1 | -1): number {
  return direction === 1 ? edge.length - edge.trimEnd : edge.trimStart;
}

export function createPen(graph: TrafficGraph) {
  const { edges, nodes } = graph;

  /** Edge end to leave the node by, or −1 for a U-turn. */
  const chooseExit = (route: Route, node: number, arrived: number): number => {
    const { ends } = nodes[node]!;
    let total = 0;
    let chosen = -1;
    for (const end of ends) {
      if (end === arrived) continue;
      const edge = edges[end >> 1]!;
      const direction = end & 1 ? -1 : 1;
      if (edge.oneWay && direction === -1) continue;
      sampleRoad(edge, laneEntry(edge, direction), sample);
      const cos = (sample.fx * route.hx + sample.fz * route.hz) * direction;
      let weight = edge.carsPerKm * (1 + STRAIGHT_BONUS * Math.max(0, cos));
      if (cos < HAIRPIN_COS) weight *= HAIRPIN_WEIGHT;
      if (edge.quiet) weight *= QUIET_WEIGHT;
      if (route.bus && edge.rank < BUS_MIN_RANK) weight *= BUS_SIDE_STREET_WEIGHT;
      // One pass weighted choice: each candidate replaces the last with its share of the sum.
      total += weight;
      if (nextRandom(route) * total < weight) chosen = end;
    }
    return chosen;
  };

  const noteJunction = (
    route: Route,
    zone: number,
    edge: number,
    rank: number,
    signal: number,
    ribbonLength: number,
  ): void => {
    if (route.junctionEnd > route.junctionFirst) {
      const last = junctionAt(route, route.junctionEnd - 1);
      if (last.zone === zone && ribbonLength - last.exit < SAME_ZONE_M) {
        // Nobody can stop between two corners of one zone: it is driven through in one go.
        last.exit = Number.POSITIVE_INFINITY;
        last.signal ||= signal;
        return;
      }
    }
    if (route.junctionEnd - route.junctionFirst >= JUNCTION_SLOTS) return;
    const junction = junctionAt(route, route.junctionEnd++);
    junction.zone = zone;
    junction.enter = ribbonLength;
    junction.exit = Number.POSITIVE_INFINITY;
    junction.rank = rank;
    junction.edge = edge;
    junction.signal = signal;
  };

  const startCurve = (route: Route, ribbonLength: number): void => {
    const from = edges[route.edge]!;
    const arrived = route.edge * 2 + (route.direction === 1 ? 1 : 0);
    const node = route.direction === 1 ? from.to : from.from;
    const end = chooseExit(route, node, arrived);
    if (end < 0) {
      route.mode = U_TURN;
      route.progress = 0;
      return;
    }
    const { x, z, hx, hz } = route;
    const to = edges[end >> 1]!;
    route.edge = end >> 1;
    route.direction = end & 1 ? -1 : 1;
    route.distance = laneEntry(to, route.direction);
    lanePose(to, route.distance, route.direction, route);
    const handle = Math.hypot(route.x - x, route.z - z) * CURVE_HANDLE;
    const { curve } = route;
    curve[0] = x;
    curve[1] = z;
    curve[2] = x + hx * handle;
    curve[3] = z + hz * handle;
    curve[4] = route.x - route.hx * handle;
    curve[5] = route.z - route.hz * handle;
    curve[6] = route.x;
    curve[7] = route.z;
    const right = hx * route.hz - hz * route.hx;
    const cos = hx * route.hx + hz * route.hz;
    route.curveSpeed = Math.min(from.speedMps, to.speedMps);
    if (nodes[node]!.junction) {
      let rank = 0;
      for (const other of nodes[node]!.ends) rank = Math.max(rank, edges[other >> 1]!.rank);
      if (rank > from.rank) route.curveSpeed = Math.min(route.curveSpeed, MINOR_CROSSING_MPS);
      const signal = Math.abs(right) > SIGNAL_TURN_SIN || cos < 0 ? Math.sign(right) : 0;
      noteJunction(route, nodes[node]!.zone, arrived, from.rank, signal, ribbonLength);
    }
    route.x = x;
    route.z = z;
    route.hx = hx;
    route.hz = hz;
    route.mode = CURVE;
    route.progress = 0;
  };

  /** Moves the pen about `step` metres; `ribbonLength` is where it stands on the ribbon. */
  const move = (route: Route, step: number, ribbonLength: number): void => {
    const edge = edges[route.edge]!;
    if (route.mode === LANE) {
      const exit = laneExit(edge, route.direction);
      const left = (exit - route.distance) * route.direction;
      route.distance = step < left ? route.distance + route.direction * step : exit;
      lanePose(edge, route.distance, route.direction, route);
      if (step >= left) startCurve(route, ribbonLength);
      return;
    }
    if (route.mode === U_TURN) {
      // Half a circle round the end of the road into the opposite lane.
      route.progress = Math.min(route.progress + step / edge.laneM, Math.PI);
      lanePose(edge, route.distance, route.direction, route);
      const { hx, hz } = route;
      const sin = Math.sin(route.progress);
      const cos = Math.cos(route.progress);
      route.x = sample.x + (hx * sin - hz * cos) * edge.laneM;
      route.z = sample.z + (hz * sin + hx * cos) * edge.laneM;
      route.hx = hx * cos + hz * sin;
      route.hz = hz * cos - hx * sin;
      if (route.progress < Math.PI) return;
      route.direction = route.direction === 1 ? -1 : 1;
      route.mode = LANE;
      return;
    }
    const c = route.curve;
    const speed = Math.hypot(slope(c, 0, route.progress), slope(c, 1, route.progress));
    const t = Math.min(route.progress + step / Math.max(speed, 0.1), 1);
    const u = 1 - t;
    route.progress = t;
    const w1 = 3 * u * u * t;
    const w2 = 3 * u * t * t;
    route.x = u * u * u * c[0]! + w1 * c[2]! + w2 * c[4]! + t * t * t * c[6]!;
    route.z = u * u * u * c[1]! + w1 * c[3]! + w2 * c[5]! + t * t * t * c[7]!;
    const dx = slope(c, 0, t);
    const dz = slope(c, 1, t);
    const length = Math.hypot(dx, dz) || 1;
    route.hx = dx / length;
    route.hz = dz / length;
    if (t < 1) return;
    route.mode = LANE;
    if (route.junctionEnd === route.junctionFirst) return;
    const junction = junctionAt(route, route.junctionEnd - 1);
    if (junction.exit === Number.POSITIVE_INFINITY) junction.exit = ribbonLength;
  };

  const speedHere = (route: Route): number => {
    if (route.mode === U_TURN) return U_TURN_SPEED_MPS;
    const cruise = route.mode === CURVE ? route.curveSpeed : edges[route.edge]!.speedMps;
    return cruise * route.pace;
  };

  const roomHere = (route: Route): number =>
    route.mode === U_TURN ? 0 : shiftRoom(edges[route.edge]!);

  const mark = (route: Route, ribbon: Ribbon): void =>
    ribbon.mark(route.mode === LANE ? route.edge : -1, route.distance);

  /** Draws one more ribbon point, RIBBON_STEP_M of travel further. */
  const extend = (route: Route, ribbon: Ribbon): void => {
    const start = (ribbon.end - 1) * RIBBON_STEP_M;
    const { hx, hz } = route;
    let travelled = 0;
    while (travelled < RIBBON_STEP_M - 1e-9) {
      const { x, z } = route;
      move(route, Math.min(PEN_STEP_M, RIBBON_STEP_M - travelled), start + travelled);
      const moved = Math.hypot(route.x - x, route.z - z);
      // The switch from a lane to a curve moves nothing; it must not stall the pen.
      travelled += Math.max(moved, 1e-3);
    }
    const bend = Math.abs(hx * route.hz - hz * route.hx) / RIBBON_STEP_M;
    const bendSpeed = Math.sqrt(BEND_ACCEL_MPS2 / Math.max(bend, 1e-6));
    const limit = Math.min(speedHere(route), Math.max(bendSpeed, MIN_BEND_SPEED_MPS));
    ribbon.push(route.x, route.z, route.hx, route.hz, limit, roomHere(route));
    mark(route, ribbon);
  };

  return {
    /** Puts the pen on a lane; the distance is moved into the part between the junctions. */
    place(
      route: Route,
      ribbon: Ribbon,
      edge: number,
      distance: number,
      direction: 1 | -1,
      /** Room wanted behind that point, m; the returned value is what there is. */
      behind: number,
    ): number {
      const road = edges[edge]!;
      const low = road.trimStart;
      const high = road.length - road.trimEnd;
      const wanted = Math.min(Math.max(distance, low), high);
      const start = Math.min(Math.max(wanted - direction * behind, low), high);
      route.mode = LANE;
      route.edge = edge;
      route.direction = direction;
      route.distance = start;
      route.progress = 0;
      route.junctionFirst = route.junctionEnd = 0;
      lanePose(road, start, direction, route);
      ribbon.clear();
      ribbon.push(route.x, route.z, route.hx, route.hz, speedHere(route), roomHere(route));
      mark(route, ribbon);
      for (let i = 0; i < RIBBON_AHEAD; i++) extend(route, ribbon);
      return Math.abs(wanted - start);
    },
    extend,
    /**
     * Sends the car back the way it came: from ribbon point `index` the rest is drawn again,
     * beginning with a U-turn. False between two streets and in a one-way street.
     */
    turnBack(route: Route, ribbon: Ribbon, index: number): boolean {
      const edge = ribbon.edge(index);
      if (index < ribbon.first || index >= ribbon.end || edge < 0 || edges[edge]!.oneWay)
        return false;
      const along = ribbon.along(index);
      sampleRoad(edges[edge]!, along, sample);
      route.mode = U_TURN;
      route.edge = edge;
      route.direction = sample.fx * ribbon.hx(index) + sample.fz * ribbon.hz(index) > 0 ? 1 : -1;
      route.distance = along;
      route.progress = 0;
      lanePose(edges[edge]!, along, route.direction, route);
      while (
        route.junctionEnd > route.junctionFirst &&
        junctionAt(route, route.junctionEnd - 1).enter > index * RIBBON_STEP_M
      )
        route.junctionEnd--;
      ribbon.cut(index);
      return true;
    },
  };
}
