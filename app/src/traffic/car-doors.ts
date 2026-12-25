// Where the driver's door of each car is, in car axes (nose to −z, the driver sits at −x). The
// models are one closed shell: car-vertex.ts cuts this door out of it and swings it. Pure.

export interface CarDoor {
  /** Front edge with the hinges, and the rear edge with the lock, m along the car. */
  hinge: number;
  end: number;
  /** Lower edge, m above the road. */
  sill: number;
  /** How far the windscreen post leans back from the belt to the roof, m. */
  rake: number;
  /** Half the width of the car at the handle, m. */
  side: number;
}

const DOORS: Readonly<Record<string, CarDoor>> = {
  vaz2107: { hinge: -0.85, end: 0.02, sill: 0.4, rake: 0.27, side: 0.83 },
  vaz2101: { hinge: -0.68, end: 0.04, sill: 0.29, rake: 0.2, side: 0.73 },
  vaz2104: { hinge: -0.97, end: 0.03, sill: 0.44, rake: 0.31, side: 0.88 },
  samara: { hinge: -0.72, end: 0.36, sill: 0.27, rake: 0.47, side: 0.69 },
  tavria: { hinge: -0.78, end: 0.44, sill: 0.36, rake: 0.6, side: 0.83 },
  nexia: { hinge: -0.88, end: 0.24, sill: 0.3, rake: 0.6, side: 0.86 },
  octavia: { hinge: -0.9, end: 0.13, sill: 0.31, rake: 0.55, side: 0.83 },
  'hero/sedan': { hinge: -0.86, end: 0.12, sill: 0.31, rake: 0.5, side: 0.87 },
};

/** Null for a car whose driver cannot be reached this way (buses, unknown models). */
export const doorOf = (model: string): CarDoor | null => DOORS[model] ?? null;
