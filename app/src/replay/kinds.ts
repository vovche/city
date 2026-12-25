// The registry of what a replay records. A new thing (a boat, a bicycle) is one object here:
// what to sample, what of the live game to hide during playback, and how to build its stand-in.
import type { Session } from '../app/session';
import type { Channel } from './types';

/** Channel values by name: a clip from an older build simply lacks the newer ones. */
export type Values = Readonly<Record<string, number | undefined>>;

export interface Puppet {
  apply(values: Values, dt: number): void;
  dispose(): void;
}

export interface Stage {
  /** Null: this one cannot be shown here; the replay goes on without it. */
  puppet(info: string): Puppet | null;
  /** After all puppets have been applied. */
  frame?(dt: number): void;
  dispose(): void;
}

export interface ActorKind {
  kind: string;
  channels: Channel[];
  /**
   * Reports everything of this kind near `around`; `values` are in channel order. A key that
   * starts with `me/` is the player, whom the cameras follow. `info` must stay the same while
   * the actor lives.
   */
  capture(
    s: Session,
    around: { x: number; z: number },
    add: (key: string, info: string, values: number[]) => void,
  ): void;
  /** Takes the live ones out of the picture; returns how to put them back. */
  hideLive?(s: Session): () => void;
  createStage(s: Session): Promise<Stage>;
}

/** Actors further than this from the player are not recorded, m. */
export const NEAR_M = 60;

const kinds = new Map<string, ActorKind>();

export function registerActorKind(kind: ActorKind): void {
  kinds.set(kind.kind, kind);
}

export const actorKinds = (): ActorKind[] => [...kinds.values()];
export const actorKind = (name: string): ActorKind | undefined => kinds.get(name);

export const metres = (name: string): Channel => ({ name, step: 0.02 });
export const ratio = (name: string): Channel => ({ name, step: 0.02 });
export const angle = (name: string): Channel => ({
  name,
  step: (Math.PI * 2) / 4096,
  angle: true,
});
export const POSE: Channel[] = [metres('x'), metres('y'), metres('z'), angle('yaw')];
