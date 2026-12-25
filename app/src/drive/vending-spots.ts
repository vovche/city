// Where the vending machines are: about one in every half kilometre of built-up land, against a wall
// that faces a road. tools/vending/place.ts writes vending-spots.json with this. Pure.

export interface Spot {
  /** Middle of the machine, m. */
  x: number;
  z: number;
  /** The way its front looks. */
  yaw: number;
}

export interface SpotCandidate extends Spot {
  /** Buildings around: the busiest place wins. */
  density: number;
}

export const VENDING_SPACING_M = 500;

/** Densest first, `first` before all; none nearer than the spacing to one already taken. */
export function spreadSpots(first: Spot, candidates: readonly SpotCandidate[]): Spot[] {
  const taken: Spot[] = [{ x: first.x, z: first.z, yaw: first.yaw }];
  const order = [...candidates].sort((a, b) => b.density - a.density || a.x - b.x || a.z - b.z);
  for (const { x, z, yaw } of order)
    if (taken.every(t => Math.hypot(t.x - x, t.z - z) >= VENDING_SPACING_M))
      taken.push({ x, z, yaw });
  return taken;
}
