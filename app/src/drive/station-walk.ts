// The ways people take between a train and the town, and where they wait. No way crosses a track:
// from the platform they walk round the station building, from the last track into the lane. Pure.
import type { StationSide } from './station-stop';

export interface Spot {
  x: number;
  z: number;
}

interface Ground {
  /** From the platform into the town; the last point is by a pavement. */
  ways: readonly (readonly Spot[])[];
  /** Where people wait for a train, away from its edge. */
  waiting: readonly Spot[];
}

const GROUND: Readonly<Record<StationSide, Ground>> = {
  platform: {
    ways: [
      [
        { x: 2080.6, z: -646.6 },
        { x: 2077.4, z: -634 },
        { x: 2075.4, z: -622 },
        { x: 2080, z: -614 },
      ],
      [
        { x: 2119, z: -636.6 },
        { x: 2115.5, z: -622 },
        { x: 2114, z: -613.5 },
        { x: 2099, z: -608 },
      ],
    ],
    waiting: [
      { x: 2090.5, z: -643.6 },
      { x: 2097, z: -641.6 },
      { x: 2104.5, z: -639.8 },
    ],
  },
  lane: {
    ways: [
      [
        { x: 2077.4, z: -702.5 },
        { x: 2077.8, z: -714 },
      ],
    ],
    waiting: [
      { x: 2096, z: -696.5 },
      { x: 2104, z: -694.2 },
      { x: 2113, z: -691.7 },
    ],
  },
};
/** One steps down from the carriage and stands clear of it this far from its side, m. */
export const CLEAR_M = 1.1;

export const waitingSpots = (side: StationSide): readonly Spot[] => GROUND[side].waiting;

/** The shorter way into the town from (x, z). */
export function wayToTown(side: StationSide, from: Spot): readonly Spot[] {
  const length = (way: readonly Spot[]): number =>
    way.reduce(
      (sum, to, i) =>
        sum + Math.hypot(to.x - (way[i - 1] ?? from).x, to.z - (way[i - 1] ?? from).z),
      0,
    );
  return GROUND[side].ways.toSorted((a, b) => length(a) - length(b))[0]!;
}
