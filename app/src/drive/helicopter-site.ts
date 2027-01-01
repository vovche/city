// Where the parked helicopter waits for the player and how close one must stand to board it.
// Pure constants: the model, the flight code and the city map all read the same place.

import { TOWN } from '../app/town';

export const HELIPAD = TOWN.helipad;

/** Nothing of the yards stands this close to the middle of the pad, m. */
export const HELIPAD_CLEAR_M = 9;

export const onHelipad = (x: number, z: number): boolean =>
  Math.hypot(x - HELIPAD.x, z - HELIPAD.z) < HELIPAD_CLEAR_M;

/** Hero id of the Vysoke school; its detailed site package replaces the tile LOD when near. */
export const SCHOOL_HERO_ID = 'school-vysoke';

/** Distance from the walker to the helicopter footprint that shows the board hint, m. */
export const HELI_ENTER_DISTANCE_M = 4.5;

/** How far from the middle of the pad the player stands after a crash, m. */
export const HELI_RESPAWN_M = 5.5;

/** A walker this far above or below the helicopter cannot climb in, m. */
export const HELI_ENTER_HEIGHT_M = 1.5;
/** A helicopter left on a roof returns to its pad once the player is this far, m. */
export const HELI_ABANDON_M = 60;

/** Footprint used for boarding, exiting and the parked collider, m. */
export const HELI_HALF_LENGTH_M = 3.4;
export const HELI_HALF_WIDTH_M = 1.6;

/** Collision id of the parked helicopter; negative so it never meets a runtime car id. */
export const HELI_RUNTIME_ID = -1_000_001;
