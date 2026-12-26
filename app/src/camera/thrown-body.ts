// The own body in a fall after a car: it plays the clip of the knockdown, or only topples while the
// clips are not there, and ends up where the clip has carried it.
import { RUN_OVER_S } from '../drive/run-over';
import type { PlayerFigure } from '../render/avatars/player-figure';
import { fallPose, placeBody, type Knockdown } from './player-knockdown';

/** The view and the body glide to where they got up in this long, s. */
const SETTLE_S = 0.35;

export interface Place {
  x: number;
  z: number;
  yaw: number;
}

export function createThrownBody(body: PlayerFigure, knockdown: Knockdown) {
  let held: { clip: 'hit_back' | 'hit_front'; yaw: number } | null = null;
  /** What is left of the way from where the clip ended to where the walker now stands. */
  const left = { x: 0, z: 0, yaw: 0, share: 0 };

  return {
    /** Puts the body on `feet`; returns the clip that shows the fall, null without one. */
    pose(feet: { x: number; y: number; z: number }, yaw: number, height: number, fallen: number) {
      const hit = knockdown.clip(yaw);
      if (hit && body.placeIn(hit.clip, 0)) {
        held = hit;
        placeBody(body.root, feet, height, hit.yaw, 0);
        body.hold({ clip: hit.clip, timeS: hit.timeS });
        return hit;
      }
      if (held) body.hold(null);
      held = null;
      const turned = yaw + left.yaw * left.share;
      const pose = fallPose(turned, knockdown.direction, fallen);
      placeBody(body.root, feet, height, pose.yaw, fallen, pose.backward);
      return null;
    },
    /** Where somebody who stood at `feet` has got up; null when no clip was played. */
    end(feet: { x: number; z: number }): Place | null {
      const end = held && body.placeIn(held.clip, RUN_OVER_S);
      if (!held || !end) return null;
      // A clip looks to +z with its left hand at +x; yaw 0 looks to −z.
      const sin = Math.sin(held.yaw + Math.PI);
      const cos = Math.cos(held.yaw + Math.PI);
      return {
        x: feet.x + end.x * cos + end.z * sin,
        z: feet.z + end.z * cos - end.x * sin,
        yaw: held.yaw + end.yaw,
      };
    },
    /** Up again: the walker stands at `to`, the body was last seen at `from`. */
    release(from: Place | null, to: Place): void {
      if (held) body.hold(null);
      held = null;
      if (!from) return;
      left.x = from.x - to.x;
      left.z = from.z - to.z;
      left.yaw = Math.atan2(Math.sin(from.yaw - to.yaw), Math.cos(from.yaw - to.yaw));
      left.share = 1;
    },
    /** How far behind the walker the view still is. */
    settle(dt: number): { x: number; z: number } {
      left.share = Math.max(0, left.share - dt / SETTLE_S);
      return { x: left.x * left.share, z: left.z * left.share };
    },
  };
}
