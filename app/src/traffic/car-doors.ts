// Where the driver's door of each car is, in car axes (nose to −z, the driver sits at −x). The
// models are one closed shell: car-vertex.ts cuts this door out of it and swings it. Pure.

export type Cabin = 'low' | 'high' | 'truck' | 'front' | 'wing';
export interface CarDoor {
  /** Passenger-side rear leaf of a patrol car. */
  rearRight?: boolean;
  cabin?: Cabin;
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
  tavria: { cabin: 'low', hinge: -0.78, end: 0.44, sill: 0.36, rake: 0.6, side: 0.83 },
  nexia: { hinge: -0.88, end: 0.24, sill: 0.3, rake: 0.6, side: 0.86 },
  octavia: { hinge: -0.9, end: 0.13, sill: 0.31, rake: 0.55, side: 0.83 },
  jetta: { hinge: -0.77, end: 0.28, sill: 0.3, rake: 0.55, side: 0.87 },
  'passat-b3': { hinge: -0.79, end: 0.26, sill: 0.3, rake: 0.55, side: 0.84 },
  'octavia-combi': { hinge: -0.78, end: 0.25, sill: 0.3, rake: 0.55, side: 0.89 },
  enyaq: { cabin: 'high', hinge: -0.84, end: 0.28, sill: 0.4, rake: 0.55, side: 0.92 },
  inster: { cabin: 'high', hinge: -0.86, end: 0.17, sill: 0.38, rake: 0.4, side: 0.79 },
  jimny: { cabin: 'high', hinge: -0.62, end: 0.62, sill: 0.44, rake: 0.2, side: 0.73 },
  smart: { cabin: 'low', hinge: -0.55, end: 0.65, sill: 0.35, rake: 0.5, side: 0.82 },
  // The nose pivots on the passenger side. Hinge and end are −x, side is nose depth.
  microlino: { cabin: 'front', hinge: -0.61, end: 0.58, sill: 0.31, rake: 0.69, side: 1.2675 },
  'police-duster': { cabin: 'high', hinge: -0.87, end: 0.28, sill: 0.45, rake: 0.4, side: 0.9 },
  'police-corolla': { hinge: -0.9, end: 0.18, sill: 0.35, rake: 0.5, side: 0.89 },
  bogdan: { cabin: 'high', hinge: -2.9, end: -1.65, sill: 0.56, rake: 0.3, side: 1.12 },
  gazelle: { cabin: 'high', hinge: -1.44, end: -0.35, sill: 0.47, rake: 0.36, side: 0.99 },
  'route-bus-city': { cabin: 'high', hinge: -4.55, end: -3.35, sill: 0.42, rake: 0.12, side: 1.23 },
  'route-bus-intercity': {
    cabin: 'high',
    hinge: -4.85,
    end: -3.65,
    sill: 0.65,
    rake: 0.12,
    side: 1.23,
  },
  'hero/cybertruck': { cabin: 'truck', hinge: -1.1, end: 0.13, sill: 0.5, rake: 0.74, side: 1 },
  'hero/van': { cabin: 'high', hinge: -1.5, end: -0.4, sill: 0.45, rake: 0.4, side: 0.97 },
  'hero/hatchback': { cabin: 'low', hinge: -0.8, end: 0.22, sill: 0.31, rake: 0.4, side: 0.82 },
  'hero/sedan': { hinge: -0.86, end: 0.12, sill: 0.31, rake: 0.5, side: 0.87 },
};

// Distances from the centre to the B pillar and the trailing seam in
// tools/cars/modern/patrol.ts. Keep the lower corner above the wheel arch.
const PASSENGER: Readonly<Record<string, CarDoor>> = {
  'police-duster': {
    rearRight: true,
    cabin: 'high',
    hinge: 0.3195,
    end: 1.3595,
    sill: 0.42,
    rake: 0.025,
    side: 0.89,
  },
  'police-corolla': {
    rearRight: true,
    hinge: 0.3,
    end: 1.35,
    sill: 0.31,
    rake: 0.027,
    side: 0.883,
  },
};
export const patrolDoor = (model: string): CarDoor | null => PASSENGER[model] ?? null;

/** Null for a car whose driver cannot be reached this way (buses, unknown models). */
export const doorOf = (model: string): CarDoor | null => DOORS[model] ?? null;
