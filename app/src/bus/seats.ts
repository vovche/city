// The places inside a bus, in its own frame: forward is -z, the doors are on the right (+x).
import type { BusKind } from './types';

export interface BusShape {
  length: number;
  width: number;
  height: number;
  /** Height of the floor over the road, m. */
  floor: number;
  /** Middle of each door, z; the first one is the front. */
  doors: readonly number[];
}

export const SHAPES: Record<BusKind, BusShape> = {
  city: { length: 10.5, width: 2.5, height: 3.05, floor: 0.42, doors: [-3.9, 0.6] },
  intercity: { length: 11.2, width: 2.5, height: 3.25, floor: 0.8, doors: [-4.2] },
};
export const DOOR_WIDTH_M = 1.2;

export interface Place {
  x: number;
  z: number;
  seated: boolean;
}

const ROW_M = 0.82;
const SIDE_X = 0.82;
const AISLE_X = 0.38;

/** Window seats first, then aisle seats, then places to stand. */
export function placesOf(kind: BusKind): Place[] {
  const { length, doors } = SHAPES[kind];
  const rows: number[] = [];
  for (let z = -length / 2 + 2.5; z < length / 2 - 0.6; z += ROW_M) rows.push(z);
  // The middle of the bus fills first: away from the driver, with a view to both ends.
  rows.sort((a, b) => Math.abs(a) - Math.abs(b));
  const free = (x: number, z: number): boolean =>
    x < 0 || doors.every(door => Math.abs(z - door) > DOOR_WIDTH_M / 2 + 0.3);
  const places: Place[] = [];
  for (const x of [-SIDE_X, SIDE_X, -AISLE_X, AISLE_X])
    for (const z of rows) if (free(x, z)) places.push({ x, z, seated: true });
  for (const z of [-2.6, -1.2, 0.6, 2.2]) places.push({ x: 0, z, seated: false });
  return places;
}
