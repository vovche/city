// Where the single trees of the forest end and the woods of the far land take their place. It is the
// end of the far pictures in the forest's own table (render/forest/forest-reach.ts).
import type { Quality } from '../../quality-levels';

/** Distance from the eye over the ground, m. */
export const WOODS_FROM_M: Readonly<Record<Quality, number>> = {
  low: 1600,
  medium: 2400,
  high: 4200,
};
/** Outside the town a package without `vegetation` has no single trees in its woods, m. */
export const BARE_WOODS_FROM_M = 1000;
