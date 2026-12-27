// Motion shared by everybody (public/people/clips.bin, and moves.bin with what is rare, both written
// by tools/people/humans/export.py):
// per frame a turn of every bone in its parent, 16 bits a number, and the way of the pelvis in hip
// heights, so that one set of clips fits children and adults. No Babylon imports.
import { rotate } from './crowd-math';
import { BONE, PEOPLE_BONES } from './people-bones';

/** Clips of moves.bin: there only after `addMoves`. */
export type MoveName =
  | `${'car_enter'|'carjack_npc'|'carjack_player'}_${import('../../traffic/car-doors').Cabin}`
  | 'jab' | 'hook' | 'punch' | 'kick' | 'guard' | 'hit_head' | 'hit_body' | 'tumble'
  | 'carjack_player' | 'carjack_npc' | 'car_enter' | 'shake_no' | 'sit' | 'squat' | 'dance_salsa'
  | 'dance_lambada' | 'dance_moonwalk' | 'bow' | 'salute' | 'facepalm' | 'peace' | 'come_here'
  | 'stop' | 'boat_board' | 'row' | 'boat_exit' | 'mount' | 'dismount' | 'ride_wait' | 'bike_ride'
  | 'scooter_start' | 'scooter_stop' | 'scooter_ride' | 'ladder_climb'
  | 'eat_bite' | 'eat_bowl' | 'drink'
  | 'sit_bench' | 'sit_eat' | 'lie_bunk' | 'rub_wrists'
  | 'swim_idle' | 'swim' | 'swim_fast' | 'hit_back' | 'hit_front'; // prettier-ignore
export type ClipName =
  | MoveName
  | 'idle' | 'walk' | 'run' | 'jump' | 'talk' | 'wave' | 'wave_both' | 'clap' | 'cheer' | 'think'
  | 'shrug' | 'nod_yes' | 'point' | 'thumbs_up' | 'six_seven' | 'dance_chicken'
  | 'dance_charleston' | 'jumping_jacks'; // prettier-ignore

export interface Clip {
  first: number;
  frames: number;
  durationS: number;
  loop: boolean;
  /** Speed the clip walks at, hip heights per second; 0 = on the spot. */
  hipsPerS: number;
  /** A clip that ends in a pose people stay in, such as sitting, goes round from here, s. */
  loopFromS?: number;
}
export interface PeopleClips {
  clips: Record<ClipName, Clip>;
  data: Int16Array;
  /** Hip heights at the full 16 bits. */
  pelvisRange: number;
}

const FILE_VERSION = 1;
const FULL = 32767;
const BONES = PEOPLE_BONES.length;
/** The root bone has no motion and is not in the file. */
const FIRST_BONE = 1;
const FRAME_NUMBERS = (BONES - FIRST_BONE) * 4 + 3;
const PELVIS_AT = (BONES - FIRST_BONE) * 4;

export function parseClips(file: Uint8Array): PeopleClips {
  const headerLength = new DataView(file.buffer, file.byteOffset).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(file.subarray(4, 4 + headerLength))) as {
    version: number;
    pelvisRange: number;
    clips: PeopleClips['clips'];
  };
  if (header.version !== FILE_VERSION) throw new Error(`clips.bin version ${header.version}`);
  const data = new Int16Array(file.slice(4 + headerLength).buffer);
  return { clips: header.clips, data, pelvisRange: header.pelvisRange };
}

/** Adds the clips of another file to the same object, so that everybody who has it can play them. */
export function addMoves(clips: PeopleClips, more: PeopleClips): void {
  if (more.pelvisRange !== clips.pelvisRange) throw new Error('clips of different measures');
  const data = new Int16Array(clips.data.length + more.data.length);
  data.set(clips.data);
  data.set(more.data, clips.data.length);
  for (const [name, clip] of Object.entries(more.clips) as [ClipName, Clip][])
    clips.clips[name] = { ...clip, first: clip.first + clips.data.length };
  clips.data = data;
}

export const hasClip = ({ clips }: PeopleClips, name: ClipName): boolean =>
  clips[name] !== undefined;

/** Where a clip has the pelvis: from its place in rest, hip heights, and the way it faces, rad. */
export interface ClipPlace {
  /** Height of the standing pelvis when converted to a specific body, m. */
  hipM?: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
}
export function clipPlace(
  { clips, data, pelvisRange }: PeopleClips,
  name: ClipName,
  timeS: number,
): ClipPlace {
  const { first, frames, durationS } = clips[name];
  const at = Math.min(1, Math.max(0, timeS / durationS)) * (frames - 1);
  const a = first + Math.min(frames - 2, Math.floor(at)) * FRAME_NUMBERS;
  const share = at - Math.floor(Math.min(frames - 2, at));
  const way = (k: number): number => {
    const from = data[a + PELVIS_AT + k]!;
    return (
      ((from + (data[a + FRAME_NUMBERS + PELVIS_AT + k]! - from) * share) * pelvisRange) / FULL
    );
  };
  // The turn of the nearer frame is close enough.
  const turnAt = share < 0.5 ? a : a + FRAME_NUMBERS;
  const turn = Array.from(data.subarray(turnAt, turnAt + 4), value => value / FULL);
  const ahead = [0, 0, 0];
  rotate(turn, 0, 0, 0, 1, ahead, 0);
  return { x: way(0), y: way(1), z: way(2), yaw: Math.atan2(ahead[0]!, ahead[2]!) };
}

/** Sums of weighted clips; `end` makes them turns again. */
export interface ClipMix {
  turns: Float32Array;
  /** Way of the pelvis from its place in rest, hip heights. */
  pelvis: Float32Array;
}
export const createClipMix = (): ClipMix => ({
  turns: new Float32Array(BONES * 4),
  pelvis: new Float32Array(3),
});

export function beginMix(mix: ClipMix): void {
  mix.turns.fill(0);
  mix.pelvis.fill(0);
}

/** Adds a clip at a time; those that do not loop hold their last frame. */
export function addClip(
  mix: ClipMix,
  { clips, data, pelvisRange }: PeopleClips,
  name: ClipName,
  timeS: number,
  weight: number,
): void {
  if (weight <= 0) return;
  const { first, frames, durationS, loop, loopFromS } = clips[name];
  let t = loop ? timeS % durationS : Math.min(durationS, Math.max(0, timeS));
  if (t < 0) t += durationS;
  if (loopFromS !== undefined && timeS > durationS)
    t = loopFromS + ((timeS - loopFromS) % (durationS - loopFromS));
  const at = (t / durationS) * (frames - 1);
  const frame = Math.min(frames - 2, Math.floor(at));
  const share = at - frame;
  const a = first + frame * FRAME_NUMBERS;
  const b = a + FRAME_NUMBERS;
  const { turns, pelvis } = mix;
  for (let i = 0; i < PELVIS_AT; i += 4) {
    const ax = data[a + i]!;
    const ay = data[a + i + 1]!;
    const az = data[a + i + 2]!;
    const aw = data[a + i + 3]!;
    const bx = data[b + i]!;
    const by = data[b + i + 1]!;
    const bz = data[b + i + 2]!;
    const bw = data[b + i + 3]!;
    const k = ax * bx + ay * by + az * bz + aw * bw < 0 ? -share : share;
    const x = ax * (1 - share) + bx * k;
    const y = ay * (1 - share) + by * k;
    const z = az * (1 - share) + bz * k;
    const w = aw * (1 - share) + bw * k;
    const o = i + FIRST_BONE * 4;
    // Each joint is turned the shorter way.
    const near = turns[o]! * x + turns[o + 1]! * y + turns[o + 2]! * z + turns[o + 3]! * w;
    const full = (near < 0 ? -weight : weight) / FULL;
    turns[o]! += x * full;
    turns[o + 1]! += y * full;
    turns[o + 2]! += z * full;
    turns[o + 3]! += w * full;
  }
  const way = (weight * pelvisRange) / FULL;
  for (let k = 0; k < 3; k++) {
    const from = data[a + PELVIS_AT + k]!;
    pelvis[k]! += (from + (data[b + PELVIS_AT + k]! - from) * share) * way;
  }
}

export function endMix({ turns }: ClipMix): void {
  turns[BONE.Root * 4 + 3] = 1;
  for (let i = 0; i < turns.length; i += 4) {
    const x = turns[i]!;
    const y = turns[i + 1]!;
    const z = turns[i + 2]!;
    const w = turns[i + 3]!;
    const k = 1 / (Math.sqrt(x * x + y * y + z * z + w * w) || 1);
    turns[i] = x * k;
    turns[i + 1] = y * k;
    turns[i + 2] = z * k;
    turns[i + 3] = w * k;
  }
}

// Mirror a clip in the sagittal plane before forward kinematics. Exchange paired
// bones and reflect their rotations, leaving the skin, clothes and normals intact.
const mirrorOf = PEOPLE_BONES.map((name, i) =>
  name.endsWith('_l')
    ? BONE[(name.slice(0, -1) + 'r') as keyof typeof BONE]
    : name.endsWith('_r')
      ? -1
      : i,
);
export function mirrorMix({ turns, pelvis }: ClipMix) {
  pelvis[0] = -pelvis[0]!;
  for (let i = 0; i < mirrorOf.length; i++) {
    const other = mirrorOf[i]!;
    if (other < 0) continue;
    for (let k = 0; k < 4; k++) {
      const sign = k === 1 || k === 2 ? -1 : 1;
      const a = i * 4 + k,
        b = other * 4 + k;
      const old = turns[a]!;
      turns[a] = sign * turns[b]!;
      turns[b] = sign * old;
    }
  }
}
