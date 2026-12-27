import type { Session } from '../app/session';

/** Where the listener sits determines how much of the outdoors gets through. */
export type Shelter = 'open' | 'car' | 'indoor' | 'helicopter';

export function shelter(s: Session): Shelter {
  if (s.heliActive) return 'helicopter';
  if (s.driveActive) return 'car';
  return s.site ? 'indoor' : 'open';
}

/** An outside camera still hears the surroundings from the player's position. */
export function listener(s: Session): { x: number; y: number; z: number } | null {
  if (s.heliActive && s.helicopter) return s.helicopter.pose();
  if (s.driveActive && s.drive) return s.drive.pose();
  if (s.walk && s.current && !s.gliding) return s.current;
  return s.scene.activeCamera?.globalPosition ?? null;
}
