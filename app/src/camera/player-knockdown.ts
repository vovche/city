// The solo player's own topple after a road or rail hit: timing and the pose about the feet.
// The impact state itself (who is hit, controls, respawn) lives in app/city-impacts.
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import {
  DOWN_S,
  fallAmount,
  RUN_OVER_S,
  runOver,
  turnInto,
  type RunOverClip,
} from '../drive/run-over';

const RISE_S = 0.7;
/** The fall of somebody who drowns or lies down is slow, s. */
const SLOW_FALL_S = 1.1;
/** Matches the car knockdown of city-impacts: fall, rest and the way up of the clip. */
export const CAR_TOPPLE_S = RUN_OVER_S;
/** The last pose is held a little, until city-impacts says that the player is up, s. */
const HELD_S = 0.5;
/** How far the chest lies in front of the soles' pivot, share of body height. */
const LIE_LIFT = 0.095;

/** Unit horizontal direction the body is thrown in. */
export interface FallDirection {
  x: number;
  z: number;
}

/** The body has turned into its fall by this share of the topple: 1 / TURN_RATE. */
const TURN_RATE = 4;

/** `beaten` and `lie` stay down until `standUp`, like `train`. */
export type FallKind = 'car' | 'train' | 'beaten' | 'drowned' | 'lie';

export interface Knockdown {
  /** `car` gets up by itself; `train` stays down until `standUp`. */
  knockDown(kind: FallKind, direction?: FallDirection): void;
  /** Where the current fall goes; null means forward along the body's own heading. */
  readonly direction: FallDirection | null;
  standUp(): void;
  /** The clip that shows this fall to somebody who looked towards `yaw`; null = only toppled. */
  clip(yaw: number): { clip: RunOverClip; yaw: number; timeS: number } | null;
  /** Advances by `dt` seconds; 0 upright .. 1 flat on the ground. */
  step(dt: number): number;
}

export function createKnockdown(): Knockdown {
  let elapsed = 0;
  let duration = 0;
  let thrown = false;
  let fall: FallDirection | null = null;
  return {
    get direction() {
      return fall;
    },
    knockDown(kind, direction) {
      // A second hit on a body already down keeps the way it lies, unless it says otherwise.
      fall = direction ?? (duration === 0 ? null : fall);
      elapsed = 0;
      duration = kind === 'car' ? CAR_TOPPLE_S + HELD_S : Infinity;
      thrown = kind === 'car' || kind === 'train' || kind === 'beaten';
    },
    standUp() {
      duration = 0;
    },
    clip(yaw) {
      if (duration === 0 || !thrown) return null;
      // Without a direction the body is thrown back.
      const way = fall ?? { x: Math.sin(yaw), z: Math.cos(yaw) };
      const hit = runOver(yaw, way.x, way.z);
      // Who does not get up by themselves lies still.
      const timeS = Math.min(elapsed, duration === Infinity ? DOWN_S : RUN_OVER_S);
      return { clip: hit.clip, yaw: turnInto(yaw, hit.yaw, timeS), timeS };
    },
    step(dt) {
      if (duration === 0) return 0;
      elapsed += dt;
      if (elapsed >= duration) {
        duration = 0;
        return 0;
      }
      if (thrown) return fallAmount(Math.min(elapsed, duration === Infinity ? DOWN_S : elapsed));
      if (elapsed < SLOW_FALL_S) return (elapsed / SLOW_FALL_S) ** 2;
      const rise = Math.max(0, (elapsed - (duration - RISE_S)) / RISE_S);
      return 1 - rise * rise * (3 - 2 * rise);
    },
  };
}

/**
 * The heading and side a body falls on to go along `direction`: it turns at most a quarter,
 * onto its front or its back, and turns back as it rises.
 */
export function fallPose(
  yaw: number,
  direction: FallDirection | null,
  amount: number,
): { yaw: number; backward: boolean } {
  if (!direction) return { yaw, backward: false };
  // Body forward is local -Z.
  const backward = -Math.sin(yaw) * direction.x - Math.cos(yaw) * direction.z < 0;
  const side = backward ? 1 : -1;
  const lying = Math.atan2(side * direction.x, side * direction.z);
  const turn = Math.atan2(Math.sin(lying - yaw), Math.cos(lying - yaw));
  return { yaw: yaw + turn * Math.min(1, amount * TURN_RATE), backward };
}

/**
 * Places a body whose origin is its middle: tipped about the soles by `amount`, forward or
 * backward, lifted so that flat on the ground it rests on it instead of sinking into it.
 */
export function placeBody(
  root: TransformNode,
  feet: { x: number; y: number; z: number },
  height: number,
  yaw: number,
  amount: number,
  backward = false,
): void {
  // Body forward is local -Z, so a negative pitch tips the head forward.
  const tilt = ((backward ? amount : -amount) * Math.PI) / 2;
  const half = height / 2;
  const along = Math.sin(tilt) * half;
  root.rotation.set(tilt, yaw, 0);
  root.position.set(
    feet.x + Math.sin(yaw) * along,
    feet.y + Math.cos(tilt) * half + amount * LIE_LIFT * height,
    feet.z + Math.cos(yaw) * along,
  );
}
