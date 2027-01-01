// The east gate of the Old Castle in Kamianets-Podilskyi: where it stands and how big it is, in
// metres of the town. Measured on photographs, see the notes of the castle models
// (world/cities/kamianets/map/assets/old-castle). `plan.py` there keeps the same numbers. Pure.

/** Middle of the passage on the axis of the wall. */
export const GATE = { x: -751.219, z: 367.058 } as const;
/** Unit vectors on the plan: out to the town, and along the wall to the south. */
export const OUT = { x: 0.9794, z: 0.202 } as const;
export const SOUTH = { x: -0.202, z: 0.9794 } as const;
/** Half the thickness of the wall; its inner face is this far from the axis into the court. */
export const HALF_WALL_M = 1;
/** The opening: a low arch over a passage that a bus fits. */
export const OPENING = { half: 1.5, height: 4.2, rise: 0.8 } as const;
/** Setts under the leaves. */
export const FLOOR_Y = 39.05;
/** The leaves hang on the court side of the wall and swing into the court, clear of the opening. */
export const LEAF = {
  /** Distance of the leaf's middle from the axis of the wall, into the court. */
  inset: 1.07,
  /** The hinge, from the middle of the passage: behind the jamb. */
  hinge: 1.6,
  thickness: 0.12,
  /** Gap over the setts. */
  foot: 0.09,
  openRad: (100 * Math.PI) / 180,
} as const;
/** The small door in either leaf beside the seam. Only the northern one (right, from the town) opens. */
export const WICKET = { from: 0.06, to: 0.94, height: 2.05 } as const;
/** The ticket office: the middle of the house, the way its side runs and half of that side. */
export const KIOSK = { x: -743.7, z: 376, dx: 0.893, dz: -0.45, half: 1.4 } as const;

/** Place seen from the gate: metres out to the town (negative = in the court) and to the south. */
export function fromGate(x: number, z: number): { out: number; south: number } {
  const dx = x - GATE.x;
  const dz = z - GATE.z;
  return { out: dx * OUT.x + dz * OUT.z, south: dx * SOUTH.x + dz * SOUTH.z };
}

/** The place `out` metres towards the town and `south` metres along the wall. */
export const atGate = (out: number, south: number): { x: number; z: number } => ({
  x: GATE.x + OUT.x * out + SOUTH.x * south,
  z: GATE.z + OUT.z * out + SOUTH.z * south,
});
