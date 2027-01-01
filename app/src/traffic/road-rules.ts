// Zebras and traffic lights of the town, pure: where drivers must look out and where the poles
// stand. A "gate" is a place across a street that a driver passes: a zebra or a stop line.
import points from './road-rule-points.json';
import standing from './signal-lamp-points.json';
import { AT_HOME, homeOnly } from '../app/town';
import { mayWalk, signalColor, SIGNAL_CYCLE_S, type SignalColor } from './signal-phase';
import { readRoadRows } from './traffic-roads';

/** Carriageway half widths of the map generator, m; other ways carry no traffic. */
const HALF_WIDTH_M: Readonly<Record<string, number>> = {
  trunk: 9,
  primary: 9,
  secondary: 7.5,
  tertiary: 5.5,
  unclassified: 3.5,
  residential: 3.5,
};
const ZEBRA_ROAD_M = 18;
const SIGNAL_ROAD_M = 22;
/** Signal nodes this close are one junction, m. */
const JUNCTION_M = 40;
/** Stop line before a signalled zebra, and past the crossing street without one, m. */
const LINE_BEFORE_ZEBRA_M = 3.5;
const LINE_PAST_STREET_M = 2.5;
const LONE_LINE_M = 6;
const PARALLEL_COS = 0.82;
const CELL_M = 64;
const NO_POINTS = { zebras: [], signals: [] };

export interface SignalRef {
  offsetS: number;
  axis: number;
}

export interface Gate {
  kind: 'zebra' | 'stop';
  x: number;
  z: number;
  /** Unit direction of the street; for a stop line, the way of the drivers it holds. */
  hx: number;
  hz: number;
  /** Half width of the carriageway, m. */
  half: number;
  signal: SignalRef | null;
}

/** A head of a traffic light as it stands in the map. */
export interface Head {
  x: number;
  z: number;
  /** Height of the foot of its pole. */
  ground: number;
  /** The way the lamps look. */
  nx: number;
  nz: number;
}

export type Pole = Head & SignalRef;

export interface RoadRules {
  gates: readonly Gate[];
  zebras: readonly Gate[];
  poles: readonly Pole[];
  /** Seconds of the shared clock. */
  now(): number;
  color(signal: SignalRef): SignalColor;
  mayWalk(signal: SignalRef): boolean;
  /** Gates whose centre is within `radius` (a square) of (x, z). */
  forNear(x: number, z: number, radius: number, visit: (gate: Gate) => void): void;
}

interface Hit {
  x: number;
  z: number;
  dx: number;
  dz: number;
  half: number;
  dist: number;
}

interface Segment {
  a: readonly [number, number];
  b: readonly [number, number];
  half: number;
}

/** Feet of (x, z) on the streets within `reach`, nearest first. */
function streetsNear(segments: readonly Segment[], x: number, z: number, reach: number): Hit[] {
  const hits: Hit[] = [];
  for (const { a, b, half } of segments) {
    const ex = b[0] - a[0];
    const ez = b[1] - a[1];
    const length2 = ex * ex + ez * ez;
    if (length2 < 1e-6) continue;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / length2));
    const px = a[0] + ex * t;
    const pz = a[1] + ez * t;
    const dist = Math.hypot(x - px, z - pz);
    if (dist >= reach) continue;
    const inv = 1 / Math.sqrt(length2);
    hits.push({ x: px, z: pz, dx: ex * inv, dz: ez * inv, half, dist });
  }
  return hits.sort((p, q) => p.dist - q.dist);
}

/** The up to two different streets through a point. */
function axesAt(segments: readonly Segment[], x: number, z: number): Hit[] {
  const axes: Hit[] = [];
  for (const hit of streetsNear(segments, x, z, SIGNAL_ROAD_M)) {
    if (axes.every(a => Math.abs(hit.dx * a.dx + hit.dz * a.dz) < PARALLEL_COS)) axes.push(hit);
    if (axes.length === 2) break;
  }
  return axes;
}

interface Junction {
  x: number;
  z: number;
  nodes: [number, number][];
  offsetS: number;
  axes: Hit[];
}

function junctionsOf(segments: readonly Segment[], nodes: readonly number[][]): Junction[] {
  const junctions: Junction[] = [];
  for (const [x, z] of nodes as [number, number][]) {
    const near = junctions.find(j => Math.hypot(j.x - x, j.z - z) < JUNCTION_M);
    if (near) near.nodes.push([x, z]);
    else junctions.push({ x, z, nodes: [[x, z]], offsetS: 0, axes: [] });
  }
  for (const junction of junctions) {
    junction.x = junction.nodes.reduce((sum, n) => sum + n[0], 0) / junction.nodes.length;
    junction.z = junction.nodes.reduce((sum, n) => sum + n[1], 0) / junction.nodes.length;
    junction.offsetS = Math.abs(Math.round(junction.x + junction.z)) % SIGNAL_CYCLE_S;
    junction.axes = axesAt(segments, junction.x, junction.z);
  }
  return junctions.filter(j => j.axes.length > 0);
}

const parallelAxis = (junction: Junction, dx: number, dz: number): number => {
  const dots = junction.axes.map(a => Math.abs(a.dx * dx + a.dz * dz));
  return dots.length > 1 && dots[1]! > dots[0]! ? 1 : 0;
};

function zebrasOf(
  segments: readonly Segment[],
  nodes: readonly number[][],
  at: Junction[],
): Gate[] {
  const gates: Gate[] = [];
  for (const [x, z] of nodes as [number, number][]) {
    const hit = streetsNear(segments, x, z, ZEBRA_ROAD_M)[0];
    if (!hit) continue;
    const junction = at.find(j => Math.hypot(j.x - hit.x, j.z - hit.z) < JUNCTION_M);
    gates.push({
      kind: 'zebra',
      x: hit.x,
      z: hit.z,
      hx: hit.dx,
      hz: hit.dz,
      half: hit.half,
      signal: junction
        ? { offsetS: junction.offsetS, axis: parallelAxis(junction, hit.dx, hit.dz) }
        : null,
    });
  }
  return gates;
}

/** A stop line on every arm of a signalled junction, before its zebra if it has one. */
function stopLines(junction: Junction, zebras: readonly Gate[]): Gate[] {
  const gates: Gate[] = [];
  junction.axes.forEach((street, axis) => {
    const cross = junction.axes[1 - axis];
    // Where the junction centre lies on this street.
    const along = (junction.x - street.x) * street.dx + (junction.z - street.z) * street.dz;
    const cx = street.x + street.dx * along;
    const cz = street.z + street.dz * along;
    for (const sign of [1, -1]) {
      const tx = street.dx * sign;
      const tz = street.dz * sign;
      let back = cross ? cross.half + LINE_PAST_STREET_M : LONE_LINE_M;
      for (const zebra of zebras) {
        const d = (zebra.x - cx) * tx + (zebra.z - cz) * tz;
        const beside = Math.abs((zebra.x - cx) * tz - (zebra.z - cz) * tx);
        if (zebra.signal && d > -1 && d < JUNCTION_M && beside < street.half)
          back = Math.max(back, d + LINE_BEFORE_ZEBRA_M);
      }
      gates.push({
        kind: 'stop',
        x: cx + tx * back,
        z: cz + tz * back,
        hx: -tx,
        hz: -tz,
        half: street.half,
        signal: { offsetS: junction.offsetS, axis },
      });
    }
  });
  return gates;
}

/** The heads that stand in the map, each on the programme of the street it looks along. */
function polesOf(junctions: readonly Junction[], heads: readonly Head[]): Pole[] {
  return heads.flatMap(head => {
    const junction = junctions.find(j => Math.hypot(j.x - head.x, j.z - head.z) < JUNCTION_M);
    if (!junction) return [];
    const axis = parallelAxis(junction, head.nx, head.nz);
    return [{ ...head, offsetS: junction.offsetS, axis }];
  });
}

export function createRoadRules(
  roads: unknown,
  now: () => number = () => Date.now() / 1000,
  nodes: { zebras: readonly number[][]; signals: readonly number[][] } = AT_HOME
    ? points
    : NO_POINTS,
  heads: readonly Head[] = homeOnly(standing),
): RoadRules {
  const segments: Segment[] = [];
  for (const road of readRoadRows(roads)) {
    const half = road && HALF_WIDTH_M[road.kind];
    if (!road || !half) continue;
    const line = road.points;
    for (let i = 1; i < line.length; i++)
      segments.push({
        a: [line[i - 1]!.x, line[i - 1]!.z],
        b: [line[i]!.x, line[i]!.z],
        half,
      });
  }
  const junctions = junctionsOf(segments, nodes.signals);
  const zebras = zebrasOf(segments, nodes.zebras, junctions);
  const gates = [...zebras, ...junctions.flatMap(j => stopLines(j, zebras))];
  const cells = new Map<number, Gate[]>();
  const key = (i: number, k: number): number => i * 4096 + k;
  for (const gate of gates) {
    const at = key(Math.floor(gate.x / CELL_M), Math.floor(gate.z / CELL_M));
    const cell = cells.get(at);
    if (cell) cell.push(gate);
    else cells.set(at, [gate]);
  }
  return {
    gates,
    zebras,
    poles: polesOf(junctions, heads),
    now,
    color: signal => signalColor(now(), signal.offsetS, signal.axis),
    mayWalk: signal => mayWalk(now(), signal.offsetS, signal.axis),
    forNear(x, z, radius, visit) {
      const lastI = Math.floor((x + radius) / CELL_M);
      const lastK = Math.floor((z + radius) / CELL_M);
      for (let i = Math.floor((x - radius) / CELL_M); i <= lastI; i++)
        for (let k = Math.floor((z - radius) / CELL_M); k <= lastK; k++) {
          const cell = cells.get(key(i, k));
          if (!cell) continue;
          for (const gate of cell)
            if (Math.abs(gate.x - x) <= radius && Math.abs(gate.z - z) <= radius) visit(gate);
        }
    },
  };
}
