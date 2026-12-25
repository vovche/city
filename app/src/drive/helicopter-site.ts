// Where the parked helicopter waits for the player and how close one must stand to board it.
// Pure constants: the model, the flight code and the city map all read the same place.

export const HELIPAD = { x: 643, z: 356, yaw: 1.05 } as const;

/** Hero id of the Vysoke school; its detailed site package replaces the tile LOD when near. */
export const SCHOOL_HERO_ID = 'school-vysoke';

/** Distance from the walker to the helicopter footprint that shows the board hint, m. */
export const HELI_ENTER_DISTANCE_M = 4.5;

/** Footprint used for boarding, exiting and the parked collider, m. */
export const HELI_HALF_LENGTH_M = 3.4;
export const HELI_HALF_WIDTH_M = 1.6;

/** Collision id of the parked helicopter; negative so it never meets a runtime car id. */
export const HELI_RUNTIME_ID = -1_000_001;
