// The player and roofs: where one can get out of a helicopter that stands on a roof, what a walker
// above the street stands on and runs into, and where the camera may be there. Pure.
import { boxDistance, type GroundBox } from './city-collision';
import { resolveQuad, type ConvexQuad } from './drive-parts';
import { quadOfCorners, type HelicopterWorld } from './helicopter-obstacles';
import { WALKER_RADIUS_M, type WalkerHeights } from './onfoot';

/** Roofs this close in height are one deck, m. */
const LEVEL_M = 0.15;
/** Free deck a person needs around them to get out: the edge and the parapet stay clear, m. */
const ROOM_M = 0.55;
/** How far from the sides of the helicopter a place is looked for, m. */
const EXIT_OFFSETS_M = [0.6, 1.1, 1.7, 2.4];
/** A walker this far above or below the helicopter walks past it, m. */
const SAME_DECK_M = 2;
const CAMERA_LIFT_M = 0.35;
const CAMERA_STEPS = 12;

export interface RoofPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export type RoofExit = { x: number; z: number; yaw: number } | 'pitched' | 'small';

function standable(world: HelicopterWorld, x: number, z: number, height: number): boolean {
  const deck = (px: number, pz: number): boolean => {
    const roof = world.roofAt(px, pz);
    return roof !== null && roof.flat && Math.abs(roof.top - height) <= LEVEL_M;
  };
  if (!deck(x, z)) return false;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    if (!deck(x + Math.cos(a) * ROOM_M, z + Math.sin(a) * ROOM_M)) return false;
  }
  return true;
}

/** A place on the deck beside the helicopter, the pilot's left first; why there is none else. */
export function findRoofExit(world: HelicopterWorld, pose: RoofPose, heli: GroundBox): RoofExit {
  const cos = Math.cos(pose.yaw);
  const sin = Math.sin(pose.yaw);
  let flat = false;
  for (const right of [-1, 0, 1])
    for (const forward of [-1.6, 0, 1.6]) {
      const roof = world.roofAt(
        pose.x + right * cos - forward * sin,
        pose.z - right * sin - forward * cos,
      );
      if (roof?.flat && Math.abs(roof.top - pose.y) <= LEVEL_M) flat = true;
    }
  if (!flat) return 'pitched';
  const places: [number, number][] = [];
  for (const offset of EXIT_OFFSETS_M) {
    for (const side of [-1, 1])
      for (const along of [0, -1, 1]) places.push([side * (heli.hv + offset), along]);
    places.push([0, heli.hu + offset], [0, -heli.hu - offset]);
  }
  for (const [right, forward] of places) {
    const x = pose.x + right * cos - forward * sin;
    const z = pose.z - right * sin - forward * cos;
    if (boxDistance(heli, x, z) < WALKER_RADIUS_M + 0.1) continue;
    if (standable(world, x, z, pose.y)) return { x, z, yaw: pose.yaw };
  }
  return 'small';
}

function quadOfBox(b: GroundBox): ConvexQuad | null {
  const corner = (u: number, v: number): [number, number] => [
    b.cx + b.ux * u * b.hu + b.vx * v * b.hv,
    b.cz + b.uz * u * b.hu + b.vz * v * b.hv,
  ];
  return quadOfCorners([...corner(1, 1), ...corner(-1, 1), ...corner(-1, -1), ...corner(1, -1)]);
}

/** Roofs and walls for a walker above the street; the parked helicopter is in the way, too. */
export function roofHeights(
  world: HelicopterWorld,
  pose: RoofPose,
  heli: GroundBox,
): WalkerHeights {
  const parked = quadOfBox(heli);
  const out = { x: 0, z: 0 };
  return {
    floorAt: (x, z, limit) => world.roofAt(x, z, limit)?.top ?? null,
    push(x, z, radius, y) {
      const at = world.walkPush(x, z, radius, y);
      if (
        parked &&
        Math.abs(y - pose.y) < SAME_DECK_M &&
        resolveQuad(parked, at.x, at.z, radius, out)
      )
        return { x: out.x, z: out.z };
      return at;
    },
  };
}

interface Point {
  x: number;
  y: number;
  z: number;
}

/**
 * The camera of a walker above the street: lifted over the roof under it, pulled in before a wall
 * that rises higher than the player.
 */
export function clipAboveRoofs(world: HelicopterWorld, target: Point, desired: Point): Point {
  let clear: Point = target;
  for (let i = 1; i <= CAMERA_STEPS; i++) {
    const t = i / CAMERA_STEPS;
    const at = {
      x: target.x + (desired.x - target.x) * t,
      y: target.y + (desired.y - target.y) * t,
      z: target.z + (desired.z - target.z) * t,
    };
    const roof = world.roofAt(at.x, at.z);
    if (roof && at.y < roof.top + CAMERA_LIFT_M) {
      // Higher than the player's eyes: a wall.
      if (roof.top > target.y - 0.5) return clear;
      at.y = roof.top + CAMERA_LIFT_M;
    }
    clear = at;
  }
  return clear;
}
