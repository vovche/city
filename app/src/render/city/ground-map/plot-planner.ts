// The plot of a private house: how far it reaches to the neighbours, to the street and to the back.
// Found from houses and road axes alone, one house at a time, so the same house always gets the
// same yard, whatever is asked first. Pure, runs in the worker.
import { chance } from './plan-math';
import type { Plot } from './plan-types';
import { ROAD_REACH_M, type House, type NearRoad, type TownIndex } from './town-index';

/** A house with a yard of its own: smaller is a shed, larger or higher something public. */
const SMALLEST_M2 = 36;
const LARGEST_M2 = 300;
const HIGHEST_M = 8.5;
/** Longer than this many widths: a row of garages or a barn. */
const LONGEST_SHAPE = 3.2;
/** A house this far behind the street edge is a second row, m. */
const SECOND_ROW_M = 26;
/** The fence stands this far behind the asphalt. */
const FENCE_M = 1.5;
/** Shortest and longest plot from the fence to the end of the garden; one length per street, m. */
const DEPTH_M = [46, 78] as const;
/** Most room beside the house, m. */
const SIDE_M = 12;
/** Along the street, probe each metre until any corner is too near another road. */
const SIDE_STEP_M = 1;
const SIDE_CLEARANCE_M = 1.2;
/** Neighbours further along the street do not matter, m. */
const NEIGHBOUR_M = 60;
/** Houses the map generator placed stand behind a fence of their own, see 28_plots.py. */
const PACKAGE_FENCE_M = 8;
const PACKAGE_GATE_M = -1.7;
const DRIVE_WIDTH_M = 2.6;

export const isShed = (house: House): boolean => house.areaM2 < SMALLEST_M2;
export const isSmallHouse = (house: House): boolean =>
  !isShed(house) &&
  house.areaM2 <= LARGEST_M2 &&
  house.heightM <= HIGHEST_M &&
  house.halfLong <= house.halfShort * LONGEST_SHAPE;

export interface PlotPlanner {
  /** Null for sheds, second rows and houses far from every road. */
  plan(house: House): Plot | null;
}

interface Extent {
  s0: number;
  s1: number;
  b0: number;
  b1: number;
}

/** `fenced(id)`: the present map package gives this house a fence with a gate in the middle. */
export function createPlotPlanner(town: TownIndex, fenced: (id: number) => boolean): PlotPlanner {
  const roads = new Map<number, NearRoad | null>();
  const roadOf = (house: House): NearRoad | null => {
    let road = roads.get(house.id);
    if (road === undefined) roads.set(house.id, (road = town.roadAt(house.x, house.z)));
    return road;
  };

  function plan(house: House): Plot | null {
    if (!isSmallHouse(house)) return null;
    const road = roadOf(house);
    if (!road) return null;
    const { x, z } = house;
    const [ux, uz] = [road.dx, road.dz];
    const [vx, vz] = [-uz * road.side, ux * road.side];
    /** The box of another house in the frame of this one. */
    const extent = ({ row }: House): Extent => {
      const box = { s0: Infinity, s1: -Infinity, b0: Infinity, b1: -Infinity };
      for (let c = 0; c < 8; c += 2) {
        const dx = row[c]! - x;
        const dz = row[c + 1]! - z;
        const s = dx * ux + dz * uz;
        const b = dx * vx + dz * vz;
        box.s0 = Math.min(box.s0, s);
        box.s1 = Math.max(box.s1, s);
        box.b0 = Math.min(box.b0, b);
        box.b1 = Math.max(box.b1, b);
      }
      return box;
    };
    const { s1: halfS, b1: halfB } = extent(house);
    /** Middle of the house to the axis, and to the edge of the asphalt. */
    const toAxis = (x - road.x) * vx + (z - road.z) * vz;
    const edge = road.half - toAxis;
    if (-halfB - edge > SECOND_ROW_M) return null;

    let left = -halfS - SIDE_M;
    let right = halfS + SIDE_M;
    let sharedLeft = false;
    let sharedRight = false;
    const around = [
      ...town.housesWithin(x - NEIGHBOUR_M, z - NEIGHBOUR_M, x + NEIGHBOUR_M, z + NEIGHBOUR_M),
    ].filter(other => other !== house && !isShed(other));
    for (const other of around) {
      const theirs = roadOf(other);
      if (!theirs || theirs.road !== road.road || theirs.side !== road.side) continue;
      const ds = (other.x - x) * ux + (other.z - z) * uz;
      const db = (other.x - x) * vx + (other.z - z) * vz;
      if (Math.abs(db) > 18) continue;
      const box = extent(other);
      if (ds > 0) {
        const middle = Math.max(halfS + 0.5, (halfS + box.s0) / 2);
        if (middle < right) [right, sharedRight] = [middle, true];
      } else {
        const middle = Math.min(-halfS - 0.5, (-halfS + box.s1) / 2);
        if (middle > left) [left, sharedLeft] = [middle, true];
      }
    }

    const roadAt = (s: number, b: number) => town.roadAt(x + ux * s + vx * b, z + uz * s + vz * b);
    // A corner plot stops before the side street.
    const gap = (s: number, b: number) => roadAt(s, b)?.distance ?? ROAD_REACH_M;
    for (const sign of [-1, 1]) {
      const end = sign < 0 ? -left : right;
      let s = halfS + 0.5;
      let clearM = 0;
      for (; s < end; s += SIDE_STEP_M) {
        // Moving one metre can close the gap by at most one metre, even if the nearest
        // road changes. Keep a full step in hand before skipping a probe.
        if (clearM < SIDE_STEP_M) {
          const at = sign * s;
          clearM = Math.min(gap(at, 0), gap(at, -halfB), gap(at, halfB + 8)) - SIDE_CLEARANCE_M;
          if (clearM <= 0) break;
        }
        clearM -= SIDE_STEP_M;
      }
      if (s >= end) continue;
      if (sign < 0) [left, sharedLeft] = [0.5 - s, false];
      else [right, sharedRight] = [s - 0.5, false];
    }

    const own = (s: number, b: number) => {
      const near = roadAt(s, b);
      return !near || (near.road === road.road && near.side === road.side);
    };
    const depth = DEPTH_M[0] + (DEPTH_M[1] - DEPTH_M[0]) * chance(road.road, road.side);
    const deepest = edge + FENCE_M + depth;
    let back = halfB + 1;
    while (back < deepest && own(0, back) && own(left * 0.7, back) && own(right * 0.7, back))
      back += 1.5;
    // Another house behind it ends the garden.
    for (const other of around) {
      const box = extent(other);
      if (box.s1 > left + 1 && box.s0 < right - 1 && box.b0 > halfB && box.b0 - 1 < back)
        back = Math.max(halfB + 1, box.b0 - 1);
    }

    const inPackage = fenced(house.id);
    const front = inPackage ? -PACKAGE_FENCE_M : Math.min(edge + FENCE_M, -halfB);
    const roomRight = right - halfS;
    const roomLeft = -left - halfS;
    const side = roomRight >= roomLeft ? 1 : -1;
    const room = Math.max(roomLeft, roomRight);
    const drive =
      room >= DRIVE_WIDTH_M + 0.6
        ? side * (halfS + Math.min(1, room - DRIVE_WIDTH_M - 0.4) + DRIVE_WIDTH_M / 2)
        : null;
    // The package draws its gate beside the middle of the house, by the first side of its box.
    const { row } = house;
    const along = (row[0]! - row[2]!) * ux + (row[1]! - row[3]!) * uz > 0 ? 1 : -1;
    const seed = Math.floor(chance(Math.round(x * 10), Math.round(z * 10)) * 65536);
    const kind = chance(seed, 3);
    return {
      house: house.id,
      x,
      z,
      ux,
      uz,
      vx,
      vz,
      left,
      right,
      front,
      back,
      halfS,
      halfB,
      road: edge,
      sharedLeft,
      sharedRight,
      gate: inPackage ? along * PACKAGE_GATE_M : (drive ?? 0),
      drive,
      driveKind: kind < 0.5 ? 0 : kind < 0.75 ? 1 : kind < 0.88 ? 2 : 3,
      seed,
    };
  }
  return { plan };
}
