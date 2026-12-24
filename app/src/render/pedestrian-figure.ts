// One pedestrian as the crowd renderer draws them: outfit, pose and the pieces of each level of
// detail. Everything per frame works in place.
import type { CrowdData } from './avatars/crowd-data';
import { rigOffset } from './avatars/crowd-data';
import { ANCHOR_BASE, RIG_FLOATS, type Lod, type PieceRange } from './avatars/crowd-format';
import { gesture, lookDownOf, type Doing } from './avatars/crowd-gestures';
import {
  BONE_FLOATS,
  createCrowdPose,
  createCrowdRig,
  writeCrowdPose,
  type CrowdPose,
  type CrowdRig,
} from './avatars/crowd-pose';
import { ROW_FLOATS, type CrowdRenderer } from './avatars/crowd-renderer';
import { dress, type CrowdOutfit } from './avatars/crowd-wardrobe';
import { PEOPLE_VARIANTS } from './avatars/people-variants';
import { STARTLED_S } from './pedestrian-behaviour';
import { PEDESTRIAN_HEIGHT_SCALE } from './pedestrian-network';
import { createPet, stepPet, writePetPose, type Pet } from './pedestrian-pet';
import { placePedestrian } from './pedestrian-place';
import type { SimPed } from './pedestrian-sim';
import { habitOf, personRoll, type Habit } from './pedestrian-traits';

const GAIT_PER_S = 6;
const LOOK_PER_S = 5;
const LOOK_YAW_MAX = 1.2;
const LOOK_PITCH_MAX = 0.4;
const EYE_HEIGHT = 0.93;
/** Radius of the soft shadow per metre of height. */
const SHADOW_PER_M = 0.21;
const PET_SHADOW_M = 0.26;
const FURS = [
  [0xb8834a, 0x3a2a20],
  [0xd9b98a, 0xf3e7d2],
  [0x3b3431, 0x8a6a4c],
  [0xf0e6d8, 0xc98f55],
  [0x8c6f58, 0xe5d3b8],
];
const DOGS = ['shepherd', 'spaniel', 'dachshund'];
const SALT = { dog: 40, fur: 41, collar: 42 };
const COLLARS = [0xd8443e, 0x3f8fd0, 0xf2c545, 0x54ad5f];

export interface Figure {
  row: number;
  variantId: number;
  habit: Habit;
  outfit: CrowdOutfit;
  rig: CrowdRig;
  pose: CrowdPose;
  doing: Doing;
  pet: { row: number; body: Pet; pieces: [PieceRange, PieceRange] } | null;
  /** Level drawn now and level wanted; null = not drawn. */
  drawn: Lod | null;
  wanted: Lod | null;
  sincePoseS: number;
}

export function createFigure(
  ped: SimPed,
  data: CrowdData,
  renderer: CrowdRenderer,
  takeRow: () => number,
  evening: boolean,
): Figure {
  const variant = PEOPLE_VARIANTS[ped.variantId]!;
  const habit = habitOf(ped.id, variant.category, ped.running, evening);
  const { id, look, running } = ped;
  const outfit = dress(
    { id, variant, look, habit, running, evening },
    data.manifest.variants[variant.id]!,
  );
  const row = takeRow();
  renderer.setLook(row, outfit, variant.heightM);
  const start = rigOffset(variant.id);
  const pose = createCrowdPose();
  pose.scale = PEDESTRIAN_HEIGHT_SCALE * outfit.scale;
  pose.headScale = outfit.headScale;
  pose.girth = outfit.girth;
  pose.stoop = outfit.stoop;
  pose.walk = ped.walking && !running ? 1 : 0;
  pose.run = ped.walking && running ? 1 : 0;
  const figure: Figure = {
    row,
    variantId: variant.id,
    habit,
    outfit,
    rig: createCrowdRig(data.rigs.subarray(start, start + RIG_FLOATS), variant.heightM),
    pose,
    doing: { habit, waving: false, startled: false, talking: false, down: false, timeS: 0 },
    pet: null,
    drawn: null,
    wanted: null,
    sincePoseS: 0,
  };
  if (habit === 'dog') {
    const roll = (salt: number): number => personRoll(id, salt);
    const { pieces, ...rig } =
      data.manifest.animals[DOGS[Math.floor(roll(SALT.dog) * DOGS.length)]!]!;
    const petRow = takeRow();
    const [fur, second] = FURS[Math.floor(roll(SALT.fur) * FURS.length)]!;
    const collar = COLLARS[Math.floor(roll(SALT.collar) * COLLARS.length)]!;
    const palette = [fur!, second!, 0, 0, 0, collar, 0, 0];
    renderer.setLook(petRow, { palette, pattern: 0, patternColor: 0 }, 1);
    figure.pet = { row: petRow, body: createPet({ pieces, ...rig }, ped), pieces };
  }
  return figure;
}

/** Turns the head towards what the mood says, at an easy pace. */
function lookAround(figure: Figure, ped: SimPed, eyeY: number, dt: number): void {
  const { pose } = figure;
  const { mood } = ped;
  let yaw = 0;
  let pitch = lookDownOf(figure.habit);
  if (mood.gazing && !ped.knock) {
    const dx = mood.gazeX - ped.x;
    const dz = mood.gazeZ - ped.z;
    const aim = Math.atan2(-dx, -dz) - ped.yaw;
    yaw = Math.max(-LOOK_YAW_MAX, Math.min(LOOK_YAW_MAX, Math.atan2(Math.sin(aim), Math.cos(aim))));
    const up =
      mood.company === 'chat'
        ? 0
        : eyeY - ped.y - EYE_HEIGHT * pose.scale * PEOPLE_VARIANTS[figure.variantId]!.heightM;
    pitch = Math.max(
      -LOOK_PITCH_MAX,
      Math.min(LOOK_PITCH_MAX, -Math.atan2(up, Math.hypot(dx, dz))),
    );
    if (mood.company === 'chat') pitch += 0.08 * Math.sin(figure.doing.timeS * 1.7);
  } else if (!ped.walking && !ped.knock && pitch === 0) {
    // Nobody stares into one point while they wait.
    yaw = 0.7 * Math.sin(figure.doing.timeS * 0.55) * Math.sin(figure.doing.timeS * 0.21);
  }
  const share = Math.min(1, dt * LOOK_PER_S);
  pose.lookYaw += (yaw - pose.lookYaw) * share;
  pose.lookPitch += (pitch - pose.lookPitch) * share;
}

/** Writes the rows of this person and their dog; `dt` is the time since their last pose. */
export function poseFigure(
  figure: Figure,
  ped: SimPed,
  renderer: CrowdRenderer,
  eyeY: number,
  timeS: number,
  dt: number,
): void {
  const { pose, doing, row, pet } = figure;
  const { rows } = renderer;
  const { mood } = ped;
  placePedestrian(pose, ped, ped.yaw, ped.knock);
  const share = Math.min(1, dt * GAIT_PER_S);
  const moving = ped.walking && !ped.knock;
  pose.walk += ((moving && !ped.running ? 1 : 0) - pose.walk) * share;
  pose.run += ((moving && ped.running ? 1 : 0) - pose.run) * share;
  // The clip steps by distance on the drawn body, which is smaller than the one it was made for.
  pose.distanceM = ped.distanceWalked;
  pose.timeS = timeS + ped.timeOffset;
  doing.timeS = pose.timeS;
  doing.waving = mood.waveS > 0;
  doing.startled = mood.hopS < STARTLED_S;
  doing.talking = mood.company === 'chat';
  doing.down = ped.knock !== null;
  lookAround(figure, ped, eyeY, dt);
  gesture(pose, doing, dt);
  const at = row * ROW_FLOATS;
  writeCrowdPose(figure.rig, pose, rows, at);
  const height = PEOPLE_VARIANTS[figure.variantId]!.heightM * pose.scale;
  renderer.setGround(row, ped.x, ped.y, ped.z, height * SHADOW_PER_M);
  if (!pet) return;
  stepPet(pet.body, ped, dt);
  const petAt = pet.row * ROW_FLOATS;
  const hand = at + ANCHOR_BASE * BONE_FLOATS + 4;
  writePetPose(pet.body, pose.timeS, rows, hand, rows, petAt);
  renderer.setGround(pet.row, pet.body.x, pet.body.y, pet.body.z, PET_SHADOW_M);
}

/** Adds the pieces of the wanted level to the index list. */
export function listFigure(figure: Figure, data: CrowdData, renderer: CrowdRenderer): void {
  const { wanted, row, outfit, pet } = figure;
  figure.drawn = wanted;
  if (wanted === null) return;
  const variant = data.manifest.variants[figure.variantId]!;
  const shape = wanted === 2 ? 1 : 0;
  renderer.add(variant.body[wanted], row);
  for (const part of outfit.parts) renderer.add(variant.parts[part]![shape], row);
  outfit.props.forEach((prop, i) => renderer.add(data.manifest.props[prop]![shape], row, i > 0));
  if (pet) renderer.add(pet.pieces[shape], pet.row);
}
