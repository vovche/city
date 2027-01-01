// Houses and roads of the map by place: the planner asks what stands near and which road is next.
import { PlaceGrid } from './plan-math';
import type { HouseRow, RoadRow } from './plan-types';

/** Half of the asphalt, m, by kind of road. */
const HALF_WIDTH_M: Readonly<Record<string, number>> = {
  motorway: 11,
  trunk: 10.5,
  primary: 9,
  secondary: 7.5,
  tertiary: 5.5,
  residential: 3.5,
  unclassified: 3.5,
  living_street: 3.5,
  service: 3,
  pedestrian: 3,
};
/** A road further away than this is not the road of a house, m. */
export const ROAD_REACH_M = 60;
/** Leave a millimetre around the current best for rounding in the squared distance test. */
const ROAD_MARGIN_M = 0.001;
const ROAD_CELL_M = 60;
const HOUSE_CELL_M = 40;

export interface House {
  id: number;
  x: number;
  z: number;
  row: HouseRow;
  areaM2: number;
  heightM: number;
  /** Unit vector of the long side, half sizes along and across it. */
  ux: number;
  uz: number;
  halfLong: number;
  halfShort: number;
}

interface Stretch {
  road: number;
  ax: number;
  az: number;
  dx: number;
  dz: number;
  length: number;
  half: number;
}
export interface NearRoad {
  road: number;
  /** Side of the road the place lies on. */
  side: 1 | -1;
  /** Metres to the edge of the asphalt, negative on it. */
  distance: number;
  half: number;
  dx: number;
  dz: number;
  /** Nearest place on the axis. */
  x: number;
  z: number;
}

export function readHouse(row: HouseRow, id: number): House {
  const x = (row[0]! + row[2]! + row[4]! + row[6]!) / 4;
  const z = (row[1]! + row[3]! + row[5]! + row[7]!) / 4;
  const ax = row[2]! - row[0]!;
  const az = row[3]! - row[1]!;
  const bx = row[4]! - row[2]!;
  const bz = row[5]! - row[3]!;
  const a = Math.hypot(ax, az);
  const b = Math.hypot(bx, bz);
  const long = Math.max(a, b, 0.1);
  return {
    id,
    x,
    z,
    row,
    areaM2: Math.abs(ax * bz - az * bx),
    heightM: row[9]! - row[8]!,
    ux: (a >= b ? ax : bx) / long,
    uz: (a >= b ? az : bz) / long,
    halfLong: long / 2,
    halfShort: Math.min(a, b) / 2,
  };
}

/** A wall or tower of a landmark model: it stands in the way, but nobody keeps a yard around it. */
export const isLandmarkBox = (house: House): boolean => house.row[10] === 1;

/** Metres from the walls of a house, negative inside. */
export function houseDistance(house: House, x: number, z: number): number {
  const dx = x - house.x;
  const dz = z - house.z;
  const u = Math.abs(dx * house.ux + dz * house.uz) - house.halfLong;
  const v = Math.abs(dz * house.ux - dx * house.uz) - house.halfShort;
  return Math.min(Math.max(u, v), 0) + Math.hypot(Math.max(u, 0), Math.max(v, 0));
}

export interface TownIndex {
  readonly houses: readonly House[];
  housesWithin(x0: number, z0: number, x1: number, z1: number): Iterable<House>;
  /** Metres to the nearest wall, at most `reach`; houses in `but` do not count. */
  roomAt(x: number, z: number, reach: number, but?: House): number;
  /** Nearest road by the distance to its edge. */
  roadAt(x: number, z: number): NearRoad | null;
}

export function createTownIndex(rows: readonly HouseRow[], roads: readonly RoadRow[]): TownIndex {
  const stretches = new PlaceGrid<Stretch>(ROAD_CELL_M);
  roads.forEach(([kind, axis], road) => {
    const half = HALF_WIDTH_M[kind] ?? 2.5;
    const reach = ROAD_REACH_M + half;
    for (let i = 0; i + 1 < axis.length; i++) {
      const [ax, az] = axis[i]!;
      const [bx, bz] = axis[i + 1]!;
      const length = Math.hypot(bx - ax, bz - az);
      if (length < 0.05) continue;
      stretches.add(
        Math.min(ax, bx) - reach,
        Math.min(az, bz) - reach,
        Math.max(ax, bx) + reach,
        Math.max(az, bz) + reach,
        { road, ax, az, dx: (bx - ax) / length, dz: (bz - az) / length, length, half },
      );
    }
  });
  const houses = rows.map(readHouse);
  const grid = new PlaceGrid<House>(HOUSE_CELL_M);
  for (const house of houses) {
    const reach = Math.hypot(house.halfLong, house.halfShort);
    grid.add(house.x - reach, house.z - reach, house.x + reach, house.z + reach, house);
  }

  return {
    houses,
    housesWithin: (x0, z0, x1, z1) => grid.within(x0, z0, x1, z1),
    roomAt(x, z, reach, but) {
      let room = reach;
      for (const house of grid.within(x - reach, z - reach, x + reach, z + reach))
        if (house !== but) room = Math.min(room, houseDistance(house, x, z));
      return room;
    },
    roadAt(x, z) {
      let best: Stretch | null = null;
      let distance = ROAD_REACH_M;
      let along = 0;
      for (const stretch of stretches.at(x, z)) {
        const t = Math.min(
          Math.max((x - stretch.ax) * stretch.dx + (z - stretch.az) * stretch.dz, 0),
          stretch.length,
        );
        const dx = stretch.ax + stretch.dx * t - x;
        const dz = stretch.az + stretch.dz * t - z;
        // A wider road can win with a more distant axis. Keep the exact test for close calls.
        const radius = distance + stretch.half + ROAD_MARGIN_M;
        if (dx * dx + dz * dz > radius * radius) continue;
        const d = Math.hypot(dx, dz) - stretch.half;
        if (d < distance) {
          distance = d;
          best = stretch;
          along = t;
        }
      }
      if (!best) return null;
      const { road, half, dx, dz } = best;
      const px = best.ax + dx * along;
      const pz = best.az + dz * along;
      const side = (x - px) * -dz + (z - pz) * dx > 0 ? 1 : -1;
      return { road, side, distance, half, dx, dz, x: px, z: pz };
    },
  };
}
