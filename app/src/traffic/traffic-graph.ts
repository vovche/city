// The street network traffic drives on: `drive.json` ways cut at shared OSM vertices into edges
// between nodes, with the lane, speed and right-of-way rank of each street class. Pure; built once.
import { trimApproach } from './footbridge-approach';
import { ONE_WAY_IDS, TWO_LANE_IDS, STATION_LOOP_IDS } from './street-facts';
import { buildRoad, readRoadRows, type Road, type TrafficPoint } from './traffic-roads';

/** Right lane centre is this far from the centre line of a main street, m. */
export const LANE_OFFSET_M = 2.2;
/** The same on narrow streets, where cars are parked along the kerb. */
export const NARROW_LANE_OFFSET_M = 1.9;
/** A driver may leave the lane towards the kerb by this much, and stays off the kerb itself, m. */
const MAX_SHIFT_M = 2.4;
const KERB_ROOM_M = 1;
/** An isolated way shorter than this would only send a car round and round, m. */
const MIN_ISOLATED_LENGTH_M = 60;
/** Vertices are shared when they agree to this, m. */
const NODE_GRID_M = 0.1;
/** A lane gives way to the turning curve this far before a junction, m. */
const MIN_JUNCTION_TRIM_M = 5;
const MAX_JUNCTION_TRIM_M = 22;
/** A car at the stop line stays this far from the centre line of a street it joins, m. */
const SIDE_ROOM_M = 6;
/** Stop line distance from the carriageway being crossed, m. */
const STOP_LINE_GAP_M = 1.5;
/** Length of the smooth join where one way continues as another, m. */
const JOINT_TRIM_M = 6;
/** A car needs this much lane between two junctions to wait there, m. */
const WAITING_ROOM_M = 6;
/** Both ends together may not use up a short edge. */
const MAX_TRIM_SHARE = 0.45;

interface StreetClass {
  /** Right of way: the higher rank goes first. */
  rank: number;
  speedMps: number;
  halfWidthM: number;
  laneM: number;
  /** Cars wanted per kilometre of street near the player. */
  carsPerKm: number;
}

const MAIN = LANE_OFFSET_M;
const NARROW = NARROW_LANE_OFFSET_M;
/** Widths are the layout widths of the map generator (map/generator, ROAD_WIDTH). */
const CLASSES: Readonly<Record<string, StreetClass>> = {
  trunk: { rank: 4, speedMps: 50 / 3.6, halfWidthM: 9, laneM: MAIN, carsPerKm: 16 },
  primary: { rank: 4, speedMps: 50 / 3.6, halfWidthM: 9, laneM: MAIN, carsPerKm: 16 },
  secondary: { rank: 3, speedMps: 13.3, halfWidthM: 7.5, laneM: MAIN, carsPerKm: 14 },
  tertiary: { rank: 2, speedMps: 12.2, halfWidthM: 5.5, laneM: MAIN, carsPerKm: 10 },
  unclassified: { rank: 1, speedMps: 9.7, halfWidthM: 3.5, laneM: NARROW, carsPerKm: 6 },
  residential: { rank: 1, speedMps: 9.2, halfWidthM: 3.5, laneM: NARROW, carsPerKm: 6 },
  living_street: { rank: 0, speedMps: 20 / 3.6, halfWidthM: 3.5, laneM: NARROW, carsPerKm: 2 },
};
const TWO_LANE_HALF_WIDTH_M = 3.5;
/** On a measured carriageway the lane centre stays this far from the kerb: half a minibus and a bit, m. */
const LANE_KERB_M = 1.3;
/** Cars on a roundabout go before everyone who enters it. */
const ROUNDABOUT_RANK = 5;

export interface RoadEdge extends Road, StreetClass {
  from: number;
  to: number;
  /** Driven only from the first point to the last. */
  oneWay: boolean;
  roundabout: boolean;
  /** Local access and dead ends are unlikely choices for a passing car. */
  quiet: boolean;
  /** The lane is replaced by a turning curve this close to the first and last point, m. */
  trimStart: number;
  trimEnd: number;
}

export interface RoadNode extends TrafficPoint {
  /** Edge ends meeting here: edge index × 2, + 1 for the last point of the edge. */
  ends: number[];
  /** Three or more edge ends: right of way applies. */
  junction: boolean;
  /** Junctions too close together for a car to wait between them share one right of way. */
  zone: number;
}

export interface TrafficGraph {
  readonly edges: readonly RoadEdge[];
  readonly nodes: readonly RoadNode[];
}

/** Class of a street kind, or null where cars do not drive. */
export function streetClass(kind: string): StreetClass | null {
  return CLASSES[kind.endsWith('_link') ? kind.slice(0, -5) : kind] ?? null;
}

/** Room to the right of the lane for driving round something in the middle of the street, m. */
export function shiftRoom(street: { halfWidthM: number; laneM: number }): number {
  return Math.min(Math.max(street.halfWidthM - street.laneM - KERB_ROOM_M, 0), MAX_SHIFT_M);
}

interface Way {
  road: Road;
  street: StreetClass;
  oneWay: boolean;
  /** A roundabout: one closed way, or a listed piece of a ring cut into several. */
  ring: boolean;
  access: boolean;
}

// Pack two signed grid coordinates exactly in a JS number. Keep the unbounded form for
// outlying coordinates so a remote road can never alias an intersection in town.
const NODE_STRIDE = 2 ** 26;
function keyOf(point: TrafficPoint): number | string {
  const x = Math.round(point.x / NODE_GRID_M);
  const z = Math.round(point.z / NODE_GRID_M);
  return Math.abs(x) < NODE_STRIDE && Math.abs(z) < NODE_STRIDE / 2
    ? x * NODE_STRIDE + z
    : `${x},${z}`;
}

function readWays(roads: unknown, ids: unknown, flow: StreetFlow = {}): Way[] {
  const oneWays = flow.oneWay ? new Set(flow.oneWay) : ONE_WAY_IDS;
  const rings = new Set(flow.roundabouts);
  const known = Array.isArray(ids) ? ids : [];
  const ways: Way[] = [];
  readRoadRows(roads).forEach((road, index) => {
    const usual = road && streetClass(road.kind);
    if (!usual) return;
    const twoLane = TWO_LANE_IDS.has(String(known[index]));
    const halfWidthM = flow.carriageways?.[String(known[index])];
    const street = twoLane
      ? { ...usual, halfWidthM: TWO_LANE_HALF_WIDTH_M, laneM: NARROW }
      : halfWidthM
        ? { ...usual, halfWidthM, laneM: Math.min(usual.laneM, halfWidthM - LANE_KERB_M) }
        : usual;
    const first = road.points[0]!;
    const last = road.points[road.points.length - 1]!;
    const oneWay = oneWays.has(String(known[index]));
    ways.push({
      road,
      street,
      oneWay,
      access: STATION_LOOP_IDS.has(String(known[index])),
      ring: oneWay && (keyOf(first) === keyOf(last) || rings.has(String(known[index]))),
    });
  });
  return ways;
}

/** Marks the edges that hang off the network like twigs: leaves are cut until none is left. */
function markQuiet(edges: readonly RoadEdge[], nodes: readonly RoadNode[]): void {
  const degree = nodes.map(node => node.ends.length);
  const queue: number[] = [];
  degree.forEach((count, node) => {
    if (count === 1) queue.push(node);
  });
  while (queue.length > 0) {
    const node = queue.pop()!;
    for (const end of nodes[node]!.ends) {
      const edge = edges[end >> 1]!;
      if (edge.quiet) continue;
      edge.quiet = true;
      const other = end & 1 ? edge.from : edge.to;
      degree[node]!--;
      if (--degree[other]! === 1) queue.push(other);
      break;
    }
  }
}

/** Joins junctions with no room for a waiting car between them; a roundabout keeps its own. */
function joinZones(edges: readonly RoadEdge[], nodes: readonly RoadNode[]): void {
  const onRing = new Set<number>();
  for (const edge of edges) if (edge.roundabout) onRing.add(edge.from).add(edge.to);
  const zoneOf = (index: number): number => {
    while (nodes[index]!.zone !== index) index = nodes[index]!.zone;
    return index;
  };
  for (const { from, to, length, trimStart, trimEnd } of edges) {
    if (!nodes[from]!.junction || !nodes[to]!.junction || onRing.has(from) || onRing.has(to))
      continue;
    if (length - trimStart - trimEnd < WAITING_ROOM_M) nodes[zoneOf(from)]!.zone = zoneOf(to);
  }
  nodes.forEach((node, index) => (node.zone = zoneOf(index)));
}

/** Unit direction in which an edge leaves the node at its `end`. */
function leaving(edge: RoadEdge, end: number): TrafficPoint {
  const { points } = edge;
  const a = end & 1 ? points[points.length - 1]! : points[0]!;
  const b = end & 1 ? points[points.length - 2]! : points[1]!;
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  return { x: (b.x - a.x) / length, z: (b.z - a.z) / length };
}

/** How far before the node the lanes of edge end `own` stop. */
function trimAt(node: RoadNode, own: number, edges: readonly RoadEdge[]): number {
  if (node.ends.length === 1) return 0;
  if (!node.junction) return JOINT_TRIM_M;
  const out = leaving(edges[own >> 1]!, own);
  let trim = MIN_JUNCTION_TRIM_M;
  for (const end of node.ends) {
    if (end === own) continue;
    const other = edges[end >> 1]!;
    trim = Math.max(trim, other.halfWidthM + STOP_LINE_GAP_M);
    // Streets that part at a sharp angle stay close together for longer.
    const way = leaving(other, end);
    const sin = Math.abs(out.x * way.z - out.z * way.x);
    if (out.x * way.x + out.z * way.z > 0) trim = Math.max(trim, SIDE_ROOM_M / sin);
  }
  return Math.min(trim, MAX_JUNCTION_TRIM_M);
}

/** Way ids driven only in their drawn direction; without a list the ways of Okhtyrka count. */
export interface StreetFlow {
  oneWay?: string[];
  /** Those of them that belong to a roundabout. */
  roundabouts?: string[];
  /** Half the room between the kerbs of a bridge by way id, where the class would be too wide, m. */
  carriageways?: Record<string, number>;
}

export interface GraphSource extends StreetFlow {
  /** [kind, [[x,z], …]][] of the package and the way id of each row. */
  roads?: unknown;
  roadIds?: unknown;
  /** Transverse vehicle barriers at pedestrian crossings. */
  carStops?: number[][];
  /** Low-detail outer-region roads, same shape as `roads`. */
  regionRoads?: unknown;
}

export function buildTrafficGraph(source: GraphSource): TrafficGraph {
  const ways = [
    ...readWays(source.roads, source.roadIds, source),
    ...readWays(source.regionRoads, null),
  ];
  /** How many edge ends meet at a vertex if every way were cut there. */
  const meeting = new Map<number | string, number>();
  for (const { road } of ways) {
    road.points.forEach((point, i) => {
      const ends = i === 0 || i === road.points.length - 1 ? 1 : 2;
      const key = keyOf(point);
      meeting.set(key, (meeting.get(key) ?? 0) + ends);
    });
  }
  const nodes: RoadNode[] = [];
  const nodeOf = new Map<number | string, number>();
  const edges: RoadEdge[] = [];
  const nodeAt = (point: TrafficPoint): number => {
    const key = keyOf(point);
    let index = nodeOf.get(key);
    if (index === undefined) {
      index = nodes.length;
      nodeOf.set(key, index);
      nodes.push({ x: point.x, z: point.z, ends: [], junction: false, zone: index });
    }
    return index;
  };
  for (const { road, street, oneWay, ring, access } of ways) {
    const { points } = road;
    const last = points.length - 1;
    const isolated =
      meeting.get(keyOf(points[0]!)) === 1 && meeting.get(keyOf(points[last]!)) === 1;
    if (isolated && road.length < MIN_ISOLATED_LENGTH_M) continue;
    let start = 0;
    for (let i = 1; i <= last; i++) {
      if (i < last && meeting.get(keyOf(points[i]!)) === 2) continue;
      const segment = points.slice(start, i + 1);
      if (source.carStops?.length) {
        if (start === 0 && meeting.get(keyOf(points[0]!)) === 1)
          trimApproach(segment, source.carStops, true);
        if (i === last && meeting.get(keyOf(points[last]!)) === 1)
          trimApproach(segment, source.carStops, false);
      }
      const piece = buildRoad(road.kind, segment);
      const index = edges.length;
      const from = nodeAt(segment[0]!);
      const to = nodeAt(segment.at(-1)!);
      edges.push({
        ...piece,
        ...street,
        rank: ring ? ROUNDABOUT_RANK : street.rank,
        from,
        to,
        oneWay,
        roundabout: ring,
        quiet: access,
        trimStart: 0,
        trimEnd: 0,
      });
      nodes[from]!.ends.push(index * 2);
      nodes[to]!.ends.push(index * 2 + 1);
      start = i;
    }
  }
  for (const node of nodes) node.junction = node.ends.length > 2;
  edges.forEach((edge, index) => {
    const most = edge.length * MAX_TRIM_SHARE;
    edge.trimStart = Math.min(trimAt(nodes[edge.from]!, index * 2, edges), most);
    edge.trimEnd = Math.min(trimAt(nodes[edge.to]!, index * 2 + 1, edges), most);
  });
  joinZones(edges, nodes);
  markQuiet(edges, nodes);
  return { edges, nodes };
}
