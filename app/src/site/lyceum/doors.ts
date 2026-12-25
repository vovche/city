// The one way in: the niche of the outside model. The street walker stops at the building's
// collider (drive.json), a few metres before the painted door.
import { ENTRANCE, toLocal, toWorld } from './plan';

/** v of the collider's north face at the niche, from drive.json. */
export const STREET_WALL = -17.8;
const TRIGGER = { half: 2.2, before: 1.6, behind: 1.5 };
const SOUTH = Math.PI;

export type Door = 'main';

export const doorFromStreet = (x: number, z: number, yaw: number): Door | null => {
  const { u, v } = toLocal(x, z);
  if (Math.abs(u - ENTRANCE.u) > TRIGGER.half) return null;
  if (v < STREET_WALL - TRIGGER.before || v > STREET_WALL + TRIGGER.behind) return null;
  return Math.cos(yaw - SOUTH) > 0.5 ? 'main' : null;
};

/** Where the player appears inside, looking in. */
export const INSIDE = { u: ENTRANCE.u, v: -10.6, y: 0, yaw: SOUTH };
/** Where the player appears on the street, looking away from the door. */
export const streetPose = (): { x: number; z: number; yaw: number } => ({
  ...toWorld(ENTRANCE.u, STREET_WALL - 4.5),
  yaw: 0,
});
export const walkedOut = (u: number, v: number): boolean =>
  v < ENTRANCE.passageEnd + 0.7 && Math.abs(u - ENTRANCE.u) < ENTRANCE.half + 0.5;
