// The air between the eye and the town: haze that lies on the land and thins out upwards, and
// clear air that turns far things blue. Pure.
import type { SkyHour } from './sky-model';

/** Where `SkyHour.haze` is measured, m. */
const HAZE_AT_M = 2400;
/** Height over which they thin out to a third. */
const HAZE_HEIGHT_M = 150;
const CLEAR_HEIGHT_M = 7000;

export interface Air {
  /** Loss per metre on the way to the ground. */
  clear: number;
  /**
   * Haze per metre, q = haze * distance: its loss q * q / (1 + q / 2) grows with the square of the
   * distance at first, so that streets stay crisp, and evenly far away.
   */
  haze: number;
}

/** The loss of the haze, the same as in `throughAir`. */
export const hazeLoss = (q: number): number => (q * q) / (1 + q / 2);

/** Share of the density at the ground that a look down from a height crosses on average. */
const thinned = (height: number, scale: number): number => {
  const h = Math.max(height, 0) / scale;
  return h < 1e-3 ? 1 : (1 - Math.exp(-h)) / h;
};

/** What the eye sees through from `height` m above the ground. */
export function airAt(hour: SkyHour, height: number): Air {
  const loss = Math.max(0, -Math.log(hour.haze) - hour.clearAir * HAZE_AT_M);
  // `hazeLoss` solved for q.
  const q = loss / 4 + Math.sqrt((loss * loss) / 16 + loss);
  return {
    clear: hour.clearAir * thinned(height, CLEAR_HEIGHT_M),
    haze: (q / HAZE_AT_M) * thinned(height, HAZE_HEIGHT_M),
  };
}
