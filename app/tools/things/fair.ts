// The stalls of the seasonal fair at the corner of Batiuka street and Kharkivskyi lane, where
// decisions of the executive committee put it: 199 of 14.11.2024 and 78 of 07.05.2025. They stand
// beside the pavement, never on it. When they are out is up to src/calendar/fair.ts.
import { SOFT, yawTowards, type Site } from './site';

/** The middle of the crossing. */
const CORNER = [672.9, 1038.6] as const;
/**
 * The two passages: the way along the street from the corner, the side the house stands on, and how
 * far from the middle of the street the tables are, m.
 */
const ROWS = [
  {
    // Batiuka street down to number 36; the gap is where a flower box and a bench stand.
    way: [-0.3591, 0.9333],
    side: [-0.9333, -0.3591],
    // Far enough for a way between the buyers and a car parked at the kerb.
    out: 7.7,
    along: [15, 18.3, 21.6, 24.9, 28.2, 38.5, 41.8, 45.1],
  },
  {
    // Kharkivskyi lane, before the end wall of the same house.
    way: [-0.9533, -0.302],
    side: [-0.302, 0.9533],
    out: 9.4,
    along: [10.3, 13.6, 16.9, 20.2],
  },
] as const;
/** Every so many stalls one has no canopy. */
const OPEN_EVERY = 3;
const GAP_M = 0.1;
const SLOPE_M = 0.3;

export function furnishFair(site: Site): void {
  let n = 0;
  for (const { way, side, out, along } of ROWS)
    for (const s of along) {
      const x = CORNER[0] + way[0] * s + side[0] * out;
      const z = CORNER[1] + way[1] * s + side[1] * out;
      const name = ++n % OPEN_EVERY ? 'fair-tent' : 'fair-table';
      if (!site.put(name, x, z, yawTowards(-side[0], -side[1]), SOFT, GAP_M, SLOPE_M))
        throw new Error(`Stall ${n} of the fair does not fit at ${x}, ${z}`);
    }
}
