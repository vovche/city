// What of a body can be touched: the head, the trunk, the forearms of a guard, as round shapes round
// the joints. Pure.
import { rotate } from '../../render/avatars/crowd-math';
import { BONE } from '../../render/avatars/people-bones';
import type { Limb } from '../clips';
import type { Level } from '../moves';
import type { Body } from './skeleton';

/** From the joint of the skull up to its middle, and radii, m. */
const SKULL_UP_M = 0.1;
export const HEAD_M = 0.115;
const CHEST_M = 0.135;
const BELLY_M = 0.15;
const FOREARM_M = 0.05;
const SHIN_M = 0.06;

/** A point and its radius: x y z r. */
export type Ball = Float64Array;
export const createBall = (): Ball => new Float64Array(4);

const v = new Float64Array(3);

export function headOf({ place, turn }: Body, out: Ball): Ball {
  const i = BONE.head;
  rotate(turn, i * 4, 0, SKULL_UP_M, 0.015, v, 0);
  for (let k = 0; k < 3; k++) out[k] = place[i * 3 + k]! + v[k]!;
  out[3] = HEAD_M;
  return out;
}

function middle(
  { place }: Body,
  a: number,
  b: number,
  share: number,
  radius: number,
  out: Ball,
): Ball {
  for (let k = 0; k < 3; k++)
    out[k] = place[a * 3 + k]! + (place[b * 3 + k]! - place[a * 3 + k]!) * share;
  out[3] = radius;
  return out;
}

/** Where a blow of this kind wants to land. `side` is the arm of the guard that meets it. */
export function aimOf(
  body: Body,
  limb: Limb,
  on: Level | 'head',
  guarded: boolean,
  x: number,
  z: number,
  out: Ball,
): Ball {
  const { place } = body;
  if (on === 'low') {
    const far = (bone: number): number =>
      Math.hypot(place[bone * 3]! - x, place[bone * 3 + 2]! - z);
    const top = far(BONE.calf_l) < far(BONE.calf_r) ? BONE.calf_l : BONE.calf_r;
    return middle(body, top, top + 1, 0.35, SHIN_M, out);
  }
  if (guarded) return middle(body, guardArm(limb), guardArm(limb) + 1, 0.55, FOREARM_M, out);
  if (on === 'high' || on === 'head') return headOf(body, out);
  return limb.startsWith('foot')
    ? middle(body, BONE.spine_02, BONE.spine_03, 0.6, CHEST_M, out)
    : middle(body, BONE.spine_01, BONE.spine_03, 0.45, BELLY_M, out);
}

/** The forearm that meets a blow: they face each other, so a right fist comes at the left arm. */
export const guardArm = (limb: Limb): number =>
  limb.endsWith('_r') ? BONE.lowerarm_l : BONE.lowerarm_r;

/** Pushes a ball of radius `r` at (x, y, z) out of the head and the trunk; whether it was inside. */
export function keepOut(body: Body, point: Float64Array, r: number): boolean {
  const { place } = body;
  let moved = false;
  const out = (cx: number, cy: number, cz: number, radius: number): void => {
    const dx = point[0]! - cx,
      dy = point[1]! - cy,
      dz = point[2]! - cz;
    const far = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const least = radius + r;
    if (far >= least || far < 1e-5) return;
    const k = least / far;
    point[0] = cx + dx * k;
    point[1] = cy + dy * k;
    point[2] = cz + dz * k;
    moved = true;
  };
  const capsule = (a: number, b: number, radius: number): void => {
    const ax = place[a * 3]!,
      ay = place[a * 3 + 1]!,
      az = place[a * 3 + 2]!;
    const bx = place[b * 3]! - ax,
      by = place[b * 3 + 1]! - ay,
      bz = place[b * 3 + 2]! - az;
    const t =
      ((point[0]! - ax) * bx + (point[1]! - ay) * by + (point[2]! - az) * bz) /
      (bx * bx + by * by + bz * bz || 1);
    const u = Math.max(0, Math.min(1, t));
    out(ax + bx * u, ay + by * u, az + bz * u, radius);
  };
  capsule(BONE.pelvis, BONE.spine_03, BELLY_M);
  capsule(BONE.spine_03, BONE.neck_01, CHEST_M);
  const head = headOf(body, skull);
  out(head[0]!, head[1]!, head[2]!, head[3]!);
  return moved;
}
const skull = createBall();
