// Where the water is for those who must keep off it, and whether the player is on it.
import { seasonNow } from '../season/state';
import { isOnWater, isWet } from '../drive/water-rules';
import type { Session } from './session';

/** True where the river or a pond covers the ground: police and passers-by do not go there. */
export const wetAt =
  (s: Session) =>
  (x: number, z: number): boolean => {
    const water = s.water?.surfaceAt(x, z) ?? null;
    if (water === null) return false;
    return isWet(s.surfaceIndex.heightAt(x, z) ?? s.collision!.walkHeight(x, z), water);
  };

/** Floating, rowing, sinking or wading. */
export function playerOnWater(s: Session): boolean {
  const at = s.driveActive ? s.drive?.pose() : s.current;
  return !!at && !seasonNow.winter && isOnWater(at.y, s.water?.surfaceAt(at.x, at.z) ?? null);
}
