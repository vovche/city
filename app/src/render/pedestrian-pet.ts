// A dog on a lead: trots beside its owner, sits out the owner's stops with a wagging tail.
// Poses the rigid parts of the baked animals into a row of the bone texture. No Babylon imports.
import { BONE_FLOATS } from './avatars/crowd-pose';
import type { AnimalRig } from './avatars/crowd-format';
import { mulQuat, rotate, setAxisAngle } from './avatars/crowd-math';

/** Place of the dog from its owner: ahead and to the left, where the lead is held, m. */
const HEEL_AHEAD_M = 0.75;
const HEEL_SIDE_M = 0.55;
const FOLLOW_PER_S = 3.2;
const TURN_PER_S = 5;
/** Further away than this it is put back at once: the owner was moved, m. */
const LOST_M = 6;
/** Radians of the leg cycle per metre for a dog one metre tall at the back. */
const STRIDE_PER_M = 5.2;
const LEG_SWING = 0.55;
const FULL_SWING_MPS = 1.1;

export interface Pet {
  rig: AnimalRig;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  phase: number;
}

export interface Owner {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export function createPet(rig: AnimalRig, owner: Owner): Pet {
  const pet = { rig, x: 0, y: 0, z: 0, yaw: owner.yaw, speed: 0, phase: 0 };
  heel(owner, pet);
  return pet;
}

function heel(owner: Owner, out: { x: number; y: number; z: number }): void {
  const fx = -Math.sin(owner.yaw);
  const fz = -Math.cos(owner.yaw);
  out.x = owner.x + fx * HEEL_AHEAD_M + fz * HEEL_SIDE_M;
  out.y = owner.y;
  out.z = owner.z + fz * HEEL_AHEAD_M - fx * HEEL_SIDE_M;
}

const goal = { x: 0, y: 0, z: 0 };

export function stepPet(pet: Pet, owner: Owner, dt: number): void {
  heel(owner, goal);
  const dx = goal.x - pet.x;
  const dz = goal.z - pet.z;
  const away = Math.hypot(dx, dz);
  const share = away > LOST_M ? 1 : Math.min(1, dt * FOLLOW_PER_S);
  pet.x += dx * share;
  pet.y += (goal.y - pet.y) * share;
  pet.z += dz * share;
  if (dt > 0 && share < 1) pet.speed += ((away * share) / dt - pet.speed) * Math.min(1, dt * 6);
  const back = pet.rig.bones[0]![3];
  pet.phase += (pet.speed * dt * STRIDE_PER_M) / Math.sqrt(Math.max(0.1, back));
  // A walking dog looks where it goes, a standing one where its owner looks.
  const aim = pet.speed > 0.35 && away > 0.02 ? Math.atan2(-dx, -dz) : owner.yaw;
  const turn = Math.atan2(Math.sin(aim - pet.yaw), Math.cos(aim - pet.yaw));
  pet.yaw += turn * Math.min(1, dt * TURN_PER_S);
}

/** Leg phases of a trot: diagonal pairs move together. */
const LEG_PHASE: Record<string, number> = {
  front_l: 0,
  back_r: 0,
  front_r: Math.PI,
  back_l: Math.PI,
};
const local = new Float64Array(4);
const spin = new Float64Array(4);
const v = new Float64Array(3);

function partTurn(name: string, pet: Pet, timeS: number, out: Float64Array): void {
  const swing = Math.min(1, pet.speed / FULL_SWING_MPS);
  const leg = LEG_PHASE[name];
  if (leg !== undefined)
    setAxisAngle(1, 0, 0, Math.sin(pet.phase + leg) * LEG_SWING * swing, out, 0);
  else if (name === 'tail')
    setAxisAngle(0, 1, 0, Math.sin(timeS * 11) * (0.55 - 0.25 * swing), out, 0);
  else if (name === 'neck') setAxisAngle(1, 0, 0, 0.1 * Math.sin(pet.phase * 2) * swing, out, 0);
  else if (name === 'head')
    setAxisAngle(0, 1, 0, 0.45 * Math.sin(timeS * 0.8) * (1 - swing), out, 0);
  else setAxisAngle(1, 0, 0, 0, out, 0);
}

/** Writes the bones at `at`; bone `lead` becomes the owner's hand at (handX, handY, handZ). */
export function writePetPose(
  pet: Pet,
  timeS: number,
  hand: Float32Array,
  handAt: number,
  out: Float32Array,
  at: number,
): void {
  const { bones } = pet.rig;
  const bob = 0.012 * Math.abs(Math.sin(pet.phase)) * Math.min(1, pet.speed);
  for (let i = 0; i < bones.length; i++) {
    const [name, parent, px, py, pz] = bones[i]!;
    const o = at + i * BONE_FLOATS;
    out[o + 7] = 1;
    if (name === 'lead') {
      // The string rests at the collar: turned like the neck, moved to the hand.
      const neck = at + parent * BONE_FLOATS;
      for (let k = 0; k < 4; k++) out[o + k] = out[neck + k]!;
      rotate(out, o, px, py, pz, v, 0);
      for (let k = 0; k < 3; k++) out[o + 4 + k] = hand[handAt + k]! - v[k]!;
      continue;
    }
    partTurn(name, pet, timeS, local);
    if (parent < 0) {
      setAxisAngle(0, 1, 0, pet.yaw + Math.PI, spin, 0);
      mulQuat(spin, 0, local, 0, out, o);
      rotate(spin, 0, px, py, pz, v, 0);
      v[0]! += pet.x;
      v[1]! += pet.y + bob;
      v[2]! += pet.z;
    } else {
      const p = at + parent * BONE_FLOATS;
      mulQuat(out, p, local, 0, out, o);
      rotate(out, p, px, py, pz, v, 0);
      for (let k = 0; k < 3; k++) v[k]! += out[p + 4 + k]!;
    }
    const [x, y, z] = v as unknown as [number, number, number];
    rotate(out, o, px, py, pz, v, 0);
    out[o + 4] = x - v[0]!;
    out[o + 5] = y - v[1]!;
    out[o + 6] = z - v[2]!;
  }
}
