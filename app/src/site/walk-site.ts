// A detailed place with its own walker (the Vysoke school, the cathedral interior): the city
// walker hands over while the player is inside one.
import type { PlayerInput, PlayerState } from '../game/state';

export interface SitePose {
  x: number;
  z: number;
  yaw: number;
}

export interface WalkSite {
  /** A calm place: no fights, no dances. */
  readonly calm: boolean;
  /** Where the player is inside; null when the site is not loaded. */
  get(): PlayerState | null;
  /** The city walker stands at `state`: true when the site takes the player over now. */
  tryEnter(state: PlayerState, input: PlayerInput | null): boolean;
  step(input: PlayerInput, dt: number): PlayerState;
  /** Where the city walker goes on when the player has walked out; null while still inside. */
  exit(state: PlayerState): SitePose | null;
  /** Gives the player up at once (travel, teleport); returns the street pose. */
  leave(): SitePose;
  /** The street pose to save for a reload. */
  streetPose(): SitePose;
  update(eyeX: number, eyeZ: number): void;
  dispose(): void;
}
