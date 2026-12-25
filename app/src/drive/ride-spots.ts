// Where the bicycle and scooter stands are: about one per two kilometres over everything built up,
// on the verge beside a road. tools/rides/place.ts writes ride-stands.json with this. Pure.

export interface Stand {
  /** Middle of the row, m. */
  x: number;
  z: number;
  /** The way the vehicles face: towards the road. */
  yaw: number;
}

export const RIDE_KINDS = ['bicycle', 'scooter'] as const;
export type RideKind = (typeof RIDE_KINDS)[number];

/** Two bicycles and two scooters in a row, m between neighbours. */
export const STAND_ROW: readonly RideKind[] = ['bicycle', 'bicycle', 'scooter', 'scooter'];
export const ROW_GAP_M = 0.75;
export const STAND_SPACING_M = 2000;

/** Where vehicle `i` of a stand waits. */
export function standPlace(stand: Stand, i: number): { x: number; z: number; yaw: number } {
  const along = (i - (STAND_ROW.length - 1) / 2) * ROW_GAP_M;
  // To the right of the way the vehicles face.
  return {
    x: stand.x + Math.cos(stand.yaw) * along,
    z: stand.z - Math.sin(stand.yaw) * along,
    yaw: stand.yaw,
  };
}

export interface Candidate extends Stand {
  /** Buildings around: what counts as built up and which place wins. */
  density: number;
}

/** Densest first, `first` before all; none nearer than the spacing to one already taken. */
export function spreadStands(first: Stand, candidates: readonly Candidate[]): Stand[] {
  const taken: Stand[] = [first];
  const order = [...candidates].sort((a, b) => b.density - a.density || a.x - b.x || a.z - b.z);
  for (const { x, z, yaw } of order)
    if (taken.every(t => Math.hypot(t.x - x, t.z - z) >= STAND_SPACING_M))
      taken.push({ x, z, yaw });
  return taken;
}
