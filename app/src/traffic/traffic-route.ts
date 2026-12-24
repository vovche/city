// Where a car goes: the state of its route and the junctions ahead of it. traffic-pen.ts draws the
// way itself. Pure.
import type { Seeded } from './traffic-roads';

/** Junctions a ribbon can hold; roundabouts put them about 10 m apart. */
export const JUNCTION_SLOTS = 8;

/** What the pen draws at the moment: a lane, a turning curve or half a circle. */
export const LANE = 0;
export const CURVE = 1;
export const U_TURN = 2;

/** A junction on the ribbon; distances are along it, m. */
export interface JunctionAhead {
  /** Right-of-way zone, see RoadNode.zone. */
  zone: number;
  /** Where the turning curve starts and ends; `exit` is Infinity until the ribbon reaches it. */
  enter: number;
  exit: number;
  /** Rank of the street the car comes from, and that street. */
  rank: number;
  edge: number;
  /** −1 left, 1 right, 0 straight on. */
  signal: number;
}

export interface Route extends Seeded {
  mode: number;
  edge: number;
  direction: 1 | -1;
  /** Distance along the edge, m. */
  distance: number;
  /** Curve parameter 0…1, or the U-turn angle 0…π. */
  progress: number;
  bus: boolean;
  /** Personal speed factor. */
  pace: number;
  /** Control points of the turning curve: x and z of four points. */
  readonly curve: Float64Array;
  curveSpeed: number;
  readonly junctions: readonly JunctionAhead[];
  /** Absolute range of valid `junctions`, addressed modulo their count. */
  junctionFirst: number;
  junctionEnd: number;
  /** Pose of the pen. */
  x: number;
  z: number;
  hx: number;
  hz: number;
}

export function createRoute(seed: number): Route {
  return {
    seed,
    mode: LANE,
    edge: 0,
    direction: 1,
    distance: 0,
    progress: 0,
    bus: false,
    pace: 1,
    curve: new Float64Array(8),
    curveSpeed: 0,
    junctions: Array.from({ length: JUNCTION_SLOTS }, () => ({
      zone: -1,
      enter: 0,
      exit: 0,
      rank: 0,
      edge: -1,
      signal: 0,
    })),
    junctionFirst: 0,
    junctionEnd: 0,
    x: 0,
    z: 0,
    hx: 0,
    hz: -1,
  };
}

export function junctionAt(route: Route, index: number): JunctionAhead {
  return route.junctions[index % JUNCTION_SLOTS]!;
}
