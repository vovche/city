// One pedestrian as the crowd renderer draws them: outfit, pose and the pieces of each level of
// detail. Everything per frame works in place.
import type { CrowdData } from './avatars/crowd-data';
import { rigOf } from './avatars/crowd-data';
import {
  ANCHOR_BASE,
  levelOf,
  type Lod,
  type PieceRange,
  type ShapePieces,
} from './avatars/crowd-format';
import { gesture, lookDownOf, type Doing } from './avatars/crowd-gestures';
import {
  advanceGait,
  BONE_FLOATS,
  createCrowdPose,
  createCrowdRig,
  writeCrowdPose,
  type CrowdPose,
  type CrowdRig,
} from './avatars/crowd-pose';
import { ROW_FLOATS, type CrowdRenderer } from './avatars/crowd-renderer';
import { dress, type CrowdOutfit } from './avatars/crowd-wardrobe';
import { uniform } from './avatars/crowd-uniform';
import {
  clipPlace,
  hasClip,
  type ClipName,
  type ClipPlace,
  type PeopleClips,
} from './avatars/people-clips';
import { PEOPLE_VARIANTS } from './avatars/people-variants';
import { actOf, stepAct } from './pedestrian-acts';
import { changeAct } from './avatars/crowd-pose';
import { STARTLED_S } from './pedestrian-behaviour';
import { PEDESTRIAN_HEIGHT_SCALE } from './pedestrian-network';
import { createPet, stepPet, writePetPose, type Pet } from './pedestrian-pet';
import { placePedestrian } from './pedestrian-place';
import type { SimPed } from './pedestrian-sim';
import { runOver, turnInto } from '../drive/run-over';
import { habitOf, personRoll, type Habit } from './pedestrian-traits';

const GAIT_PER_S = 6;
const DEED_PER_S = 11;
const LOOK_PER_S = 5;
const LOOK_YAW_MAX = 1.2;
const LOOK_PITCH_MAX = 0.4;
const BOW_RAD = 0.32;
const EYE_HEIGHT = 0.93;
/** Radius of the soft shadow per metre of height. */
const SHADOW_PER_M = 0.21;
const PET_SHADOW_M = 0.26;
const PET_SIZE = { heightM: 1, chestM: 0 };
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
  shape: ShapePieces;
  /** The pieces that clothe the shape, head included, and what the hands hold. */
  pieces: (readonly PieceRange[])[];
  /** Distance already turned into steps, m. */
  steppedM: number;
  habit: Habit;
  /** Dressed for rain. */
  raining: boolean;
  outfit: CrowdOutfit;
  rig: CrowdRig;
  pose: CrowdPose;
  doing: Doing;
  pet: { row: number; body: Pet; piece: PieceRange } | null;
  /** Level drawn now and level wanted; null = not drawn. */
  drawn: Lod | null;
  wanted: Lod | null;
  sincePoseS: number;
}

type DressedPerson = Pick<
  SimPed,
  | 'id'
  | 'variantId'
  | 'look'
  | 'guest'
  | 'driverSeed'
  | 'transitDriver'
  | 'officer'
  | 'medic'
  | 'inspector'
  | 'soldier'
  | 'running'
  | 'walking'
  | 'x'
  | 'y'
  | 'z'
  | 'yaw'
  | 'distanceWalked'
>;
function outfitOf(
  ped: DressedPerson,
  shape: ShapePieces,
  evening: boolean,
  raining: boolean,
): { habit: Habit; outfit: CrowdOutfit } {
  const variant = PEOPLE_VARIANTS[ped.variantId]!;
  const habit = ped.guest ? 'plain' : habitOf(ped.id, variant.category, ped.running, raining);
  const person = {
    id: ped.driverSeed ?? ped.id,
    transit: !!ped.transitDriver,
    variant,
    look: ped.look,
    habit,
    running: ped.running,
    evening,
  };
  const outfit = ped.officer
    ? uniform(person, shape, ped.medic, ped.soldier ? 'soldier' : ped.inspector)
    : dress(person, shape);
  return { habit, outfit };
}

/** Opens or closes the umbrella as the rain comes and goes; true when the pieces changed. */
export function followRain(
  figure: Figure,
  ped: SimPed,
  renderer: CrowdRenderer,
  evening: boolean,
  raining: boolean,
): boolean {
  if (figure.raining === raining) return false;
  figure.raining = raining;
  const { habit, outfit } = outfitOf(ped, figure.shape, evening, raining);
  if (habit === figure.habit) return false;
  figure.habit = figure.doing.habit = habit;
  figure.outfit = outfit;
  figure.pieces = outfit.parts.map(part => figure.shape.parts[part]!);
  renderer.setLook(figure.row, outfit, figure.shape);
  return true;
}

export function createFigure(
  ped: DressedPerson,
  data: CrowdData,
  clips: PeopleClips,
  renderer: CrowdRenderer,
  takeRow: () => number,
  evening: boolean,
  raining: boolean,
): Figure {
  const variant = PEOPLE_VARIANTS[ped.variantId]!;
  const { id } = ped;
  const { shapes, animals } = data.manifest;
  const shapeIndex = shapes.findIndex(({ key }) => key === variant.shape);
  const shape = shapes[shapeIndex]!;
  const { habit, outfit } = outfitOf(ped, shape, evening, raining);
  const row = takeRow();
  renderer.setLook(row, outfit, shape);
  const pose = createCrowdPose();
  pose.scale = (PEDESTRIAN_HEIGHT_SCALE * outfit.scale * variant.heightM) / shape.heightM;
  pose.headScale = outfit.headScale;
  pose.girth = outfit.girth;
  pose.stoop = outfit.stoop;
  pose.walk = ped.walking && !ped.running ? 1 : 0;
  pose.run = ped.walking && ped.running ? 1 : 0;
  const figure: Figure = {
    row,
    variantId: variant.id,
    shape,
    pieces: outfit.parts.map(part => shape.parts[part]!),
    steppedM: ped.distanceWalked,
    habit,
    raining,
    outfit,
    rig: createCrowdRig(rigOf(data, shapeIndex), clips),
    pose,
    doing: { habit, waving: false, startled: false, talking: false, down: false, timeS: 0 },
    pet: null,
    drawn: null,
    wanted: null,
    sincePoseS: 0,
  };
  if (habit === 'dog') {
    const roll = (salt: number): number => personRoll(id, salt);
    const animal = animals[DOGS[Math.floor(roll(SALT.dog) * DOGS.length)]!]!;
    const petRow = takeRow();
    const [fur, second] = FURS[Math.floor(roll(SALT.fur) * FURS.length)]!;
    const collar = COLLARS[Math.floor(roll(SALT.collar) * COLLARS.length)]!;
    const palette = [fur!, second!, 0, 0, 0, collar, 0, 0];
    renderer.setLook(petRow, { palette, pattern: 0, patternColor: 0 }, PET_SIZE);
    figure.pet = { row: petRow, body: createPet(animal, ped), piece: animal.piece };
  }
  return figure;
}

/** Turns the head towards what the mood says, at an easy pace. */
function lookAround(
  figure: Figure,
  ped: SimPed,
  eyeY: number,
  dt: number,
  observing: boolean,
): void {
  const { pose } = figure;
  const { mood } = ped;
  let yaw = 0;
  let pitch = lookDownOf(figure.habit);
  if (observing) pitch = ped.knock ? 0 : BOW_RAD;
  else if (mood.gazing && !ped.knock && !ped.deed) {
    const dx = mood.gazeX - ped.x;
    const dz = mood.gazeZ - ped.z;
    const aim = Math.atan2(-dx, -dz) - ped.yaw;
    yaw = Math.max(-LOOK_YAW_MAX, Math.min(LOOK_YAW_MAX, Math.atan2(Math.sin(aim), Math.cos(aim))));
    const up =
      mood.company === 'chat' ? 0 : eyeY - ped.y - EYE_HEIGHT * pose.scale * figure.shape.heightM;
    pitch = Math.max(
      -LOOK_PITCH_MAX,
      Math.min(LOOK_PITCH_MAX, -Math.atan2(up, Math.hypot(dx, dz))),
    );
    if (mood.company === 'chat') pitch += 0.08 * Math.sin(figure.doing.timeS * 1.7);
  } else if (!ped.walking && !ped.knock && !ped.deed && pitch === 0) {
    // Nobody stares into one point while they wait.
    yaw = 0.7 * Math.sin(figure.doing.timeS * 0.55) * Math.sin(figure.doing.timeS * 0.21);
  }
  const share = Math.min(1, dt * LOOK_PER_S);
  pose.lookYaw += (yaw - pose.lookYaw) * share;
  pose.lookPitch += (pitch - pose.lookPitch) * share;
}

/** Shows the clip of a deed; false when there is none, and the usual acts go on. */
function stepDeedPose(pose: CrowdPose, ped: SimPed, clips: PeopleClips, dt: number): boolean {
  pose.pastS += dt;
  pose.pastWeight = Math.max(0, pose.pastWeight - dt * DEED_PER_S);
  const clip = ped.deed?.clip;
  if (!clip || !hasClip(clips, clip)) return false;
  if (pose.act !== clip || ped.deed!.atS < pose.actS) changeAct(pose, clip);
  pose.actS = ped.deed!.atS;
  pose.actWeight = ped.deed!.kind === 'scene' ? 1 : Math.min(1, pose.actWeight + dt * DEED_PER_S);
  return true;
}

/** Shows the fall and the way up after a car; false until the clips are there. */
function stepKnockPose(pose: CrowdPose, ped: SimPed, clips: PeopleClips, dt: number): boolean {
  if (!ped.knock) return false;
  const { clip, yaw } = runOver(ped.yaw, ped.knock.dirX, ped.knock.dirZ);
  if (!hasClip(clips, clip)) return false;
  const atS = ped.knock.elapsedS;
  if (pose.act !== clip) changeAct(pose, clip);
  pose.pastS += dt;
  pose.pastWeight = Math.max(0, pose.pastWeight - dt * DEED_PER_S);
  pose.actS = atS;
  pose.actWeight = Math.min(1, pose.actWeight + dt * DEED_PER_S);
  pose.walk = pose.run = 0;
  placePedestrian(pose, ped, turnInto(ped.yaw, yaw, atS), null);
  return true;
}

/** Writes the rows of this person and their dog; `dt` is the time since their last pose. */
export function poseFigure(
  figure: Figure,
  ped: SimPed,
  renderer: CrowdRenderer,
  eyeY: number,
  timeS: number,
  dt: number,
  observing = false,
): void {
  const { pose, doing, row, pet } = figure;
  const { rows } = renderer;
  const { mood } = ped;
  placePedestrian(pose, ped, ped.yaw, ped.knock);
  const share = Math.min(1, dt * GAIT_PER_S);
  const moving = !observing && ped.walking && !ped.knock;
  const running = ped.running || ped.hurryS > 0 || ped.deed?.kind === 'chase';
  pose.walk += ((moving && !running ? 1 : 0) - pose.walk) * share;
  pose.run += ((moving && running ? 1 : 0) - pose.run) * share;
  advanceGait(figure.rig, pose, ped.distanceWalked - figure.steppedM);
  figure.steppedM = ped.distanceWalked;
  pose.timeS = timeS + ped.timeOffset;
  doing.timeS = pose.timeS;
  doing.waving = !observing && mood.waveS > 0;
  doing.startled = !observing && mood.hopS < STARTLED_S;
  doing.talking = !observing && mood.company === 'chat';
  doing.down = ped.knock !== null || ped.deed?.clip != null;
  const { category } = PEOPLE_VARIANTS[figure.variantId]!;
  const wanted = observing
    ? null
    : actOf({
        id: ped.id,
        category,
        habit: figure.habit,
        still: !ped.walking && !doing.down && !doing.startled,
        talksTo: doing.talking ? mood.partner : null,
        waving: doing.waving,
        timeS,
      });
  const hit = stepKnockPose(pose, ped, figure.rig.clips, dt);
  if (!hit && (observing || !stepDeedPose(pose, ped, figure.rig.clips, dt)))
    stepAct(pose, wanted, figure.rig.clips, dt);
  lookAround(figure, ped, eyeY, dt, observing);
  gesture(pose, doing, dt);
  const at = row * ROW_FLOATS;
  writeCrowdPose(figure.rig, pose, rows, at);
  const height = figure.shape.heightM * pose.scale;
  renderer.setGround(row, ped.x, ped.y, ped.z, height * SHADOW_PER_M);
  if (!pet) return;
  if (observing) pet.body.speed = 0;
  else stepPet(pet.body, ped, dt);
  const petAt = pet.row * ROW_FLOATS;
  const hand = at + ANCHOR_BASE * BONE_FLOATS + 4;
  writePetPose(pet.body, pose.timeS, rows, hand, rows, petAt);
  renderer.setGround(pet.row, pet.body.x, pet.body.y, pet.body.z, PET_SHADOW_M);
}

/** Where a clip has the pelvis of this person, m; null while the clip is not loaded. */
export function placeInClip(
  { rig, pose }: Figure,
  clip: ClipName,
  timeS: number,
): ClipPlace | null {
  if (!hasClip(rig.clips, clip)) return null;
  const { x, y, z, yaw } = clipPlace(rig.clips, clip, timeS);
  const hipM = rig.hipM * pose.scale;
  return { x: x * hipM, y: y * hipM, z: z * hipM, yaw, hipM };
}

/** Adds the pieces of the wanted level to the index list. */
export function listFigure(figure: Figure, data: CrowdData, renderer: CrowdRenderer): void {
  const { wanted, row, outfit, pet } = figure;
  figure.drawn = wanted;
  if (wanted === null) return;
  for (const levels of figure.pieces) renderer.add(levelOf(levels, wanted), row);
  outfit.props.forEach((prop, i) => renderer.add(data.manifest.props[prop]!, row, i > 0));
  if (pet) renderer.add(pet.piece, pet.row);
}
