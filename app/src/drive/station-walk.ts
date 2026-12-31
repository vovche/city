// The ways people take between a train and the town, and where they wait. No way crosses a track:
// from the platform they walk along the train and round the station building, from the last track
// into the lane. Pure.
import type { StationSide } from './station-stop';

export interface Spot {
  x: number;
  z: number;
}

interface Ground {
  /**
   * The strip along the train that is clear of kiosks, planters and benches: everybody walks on it
   * to the end where their way into the town begins. Absent where the ground is open anyway.
   */
  strip?: readonly [Spot, Spot];
  /** From the station into the town; the last point is by a pavement. */
  ways: readonly (readonly Spot[])[];
  /** Where people wait for a train, away from its edge. */
  waiting: readonly Spot[];
}

/** The ends of the strip, 2.7 m from the middle of the track: past the outermost doors. */
const WEST_END: Spot = { x: 2077.72, z: -650.87 };
const EAST_END: Spot = { x: 2123.56, z: -638.4 };

// Measured against assets/things/street.json and drive.json: tests/unit/station-walk.test.ts.
const GROUND: Readonly<Record<StationSide, Ground>> = {
  platform: {
    strip: [WEST_END, EAST_END],
    ways: [
      [
        WEST_END,
        { x: 2075.8, z: -643.8 },
        { x: 2077.4, z: -634 },
        { x: 2075.4, z: -622 },
        { x: 2080, z: -614 },
      ],
      [
        EAST_END,
        { x: 2121.1, z: -629.5 },
        { x: 2115.5, z: -622 },
        { x: 2114, z: -613.5 },
        { x: 2099, z: -608 },
      ],
    ],
    waiting: [
      { x: 2095.7, z: -642.6 },
      { x: 2101.5, z: -641 },
      { x: 2107.3, z: -639.4 },
    ],
  },
  lane: {
    ways: [
      [
        { x: 2077.4, z: -702.5 },
        { x: 2078.3, z: -714 },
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
/** Out of a train people walk up to this far beside one another, m. */
export const OFF_M = 0.6;

export const waitingSpots = (side: StationSide): readonly Spot[] => GROUND[side].waiting;

/** The point of the line through `a` and `b` that is abreast of `p`. */
function abreast([a, b]: readonly [Spot, Spot], p: Spot): Spot {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz);
  return { x: a.x + dx * t, z: a.z + dz * t };
}

/** The shorter way into the town from (x, z), over the strip along the train where there is one. */
export function wayToTown(side: StationSide, from: Spot): readonly Spot[] {
  const { strip, ways } = GROUND[side];
  const length = (way: readonly Spot[]): number =>
    way.reduce(
      (sum, to, i) =>
        sum + Math.hypot(to.x - (way[i - 1] ?? from).x, to.z - (way[i - 1] ?? from).z),
      0,
    );
  return ways
    .map(points => (strip ? [abreast(strip, from), ...points] : points))
    .toSorted((a, b) => length(a) - length(b))[0]!;
}

/**
 * The same for one of several who get out together, `off` m beside the others. On the strip they
 * keep to its line: there is no room beside it.
 */
export function spreadWay(side: StationSide, from: Spot, off: number): Spot[] {
  const beside = GROUND[side].strip ? 1 : 0;
  return wayToTown(side, from).map(({ x, z }, i) =>
    i < beside ? { x, z } : { x: x + off, z: z + off / 2 },
  );
}
