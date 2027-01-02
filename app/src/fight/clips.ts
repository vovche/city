// The moves of the arena (public/people/fight.bin, baked by tools/people/fight/bake.py): recorded
// fighters as turns of 22 bones, the pelvis over the floor and the way of the whole body. Pure.

export type Side = 'l' | 'r';
/** The joint that lands: the fist, the foot or the knee. */
export type Limb = 'hand_l' | 'hand_r' | 'foot_l' | 'foot_r' | 'calf_r' | 'calf_l';

export interface ClipStrike {
  limb: Limb;
  timeS: number;
  /** Where the joint is from the body and how fast it flies, in hip heights (per second). */
  place: [number, number, number];
  speed: [number, number, number];
}

export interface FightClip {
  first: number;
  frames: number;
  durationS: number;
  loop: boolean;
  /** When each foot stands, s. */
  planted: Record<Side, [number, number][]>;
  strikes: ClipStrike[];
}

export const FIGHT_CLIPS = [
  'stance',
  'jab',
  'cross',
  'body_lead',
  'body_rear',
  'hook',
  'uppercut',
  'front_kick',
  'step_kick',
  'roundhouse',
  'side_kick',
  'low_kick',
  'tornado',
  'knee',
  'gut',
  'sway',
  'fall_back',
  'fall_front',
  'rise_back',
  'rise_front',
  'flex',
  'salute',
] as const;
export type FightClipName = (typeof FIGHT_CLIPS)[number];

export interface FightClips {
  clips: Record<FightClipName, FightClip>;
  data: Int16Array;
  /** Hip heights at the full 16 bits. */
  range: number;
}

const VERSION = 1;
const FULL = 32767;
/** Bones of a frame: all but the root, which never moves. */
export const CLIP_BONES = 22;
const FRAME = CLIP_BONES * 4 + 5;
const LEFT_FIRST = 6;

export function parseFightClips(file: Uint8Array): FightClips {
  const length = new DataView(file.buffer, file.byteOffset).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(file.subarray(4, 4 + length))) as {
    version: number;
    range: number;
    clips: FightClips['clips'];
  };
  if (header.version !== VERSION)
    throw new Error(`fight.bin version ${header.version}, expected ${VERSION}`);
  // The typed array needs an even start.
  const data = new Int16Array(file.slice(4 + length).buffer);
  return { clips: header.clips, data, range: header.range };
}

/** One moment of a clip. */
export interface ClipFrame {
  /** Turns of the bones in their parents, x y z w each. */
  turns: Float64Array;
  /** The pelvis from its place at rest, hip heights. */
  pelvis: Float64Array;
  /** How far the body has gone since the beginning, hip heights: to its left, ahead. */
  way: Float64Array;
}

export const createFrame = (): ClipFrame => ({
  turns: new Float64Array(CLIP_BONES * 4),
  pelvis: new Float64Array(3),
  way: new Float64Array(2),
});

/** The same bone on the other side of the body. */
const OTHER = Array.from({ length: CLIP_BONES }, (_, i) => {
  if (i < LEFT_FIRST) return i;
  const arms = i < 14;
  const at = i - (arms ? LEFT_FIRST : 14);
  return (arms ? LEFT_FIRST : 14) + ((at + 4) % 8);
});

export function sampleClip(
  { clips, data, range }: FightClips,
  name: FightClipName,
  timeS: number,
  mirrored: boolean,
  out: ClipFrame,
): void {
  const { first, frames, durationS, loop } = clips[name];
  const round = loop ? ((timeS % durationS) + durationS) % durationS : timeS;
  const at = Math.max(0, Math.min(1, round / durationS)) * (frames - 1);
  const low = Math.min(frames - 2, Math.floor(at));
  const share = at - low;
  const a = first + low * FRAME;
  const b = a + FRAME;
  const { turns, pelvis, way } = out;
  const flip = mirrored ? -1 : 1;
  for (let i = 0; i < CLIP_BONES; i++) {
    const from = (mirrored ? OTHER[i]! : i) * 4;
    let dot = 0;
    for (let k = 0; k < 4; k++) dot += data[a + from + k]! * data[b + from + k]!;
    const sign = dot < 0 ? -1 : 1;
    let length = 0;
    for (let k = 0; k < 4; k++) {
      let value = data[a + from + k]! * (1 - share) + data[b + from + k]! * sign * share;
      if (k === 1 || k === 2) value *= flip;
      turns[i * 4 + k] = value;
      length += value * value;
    }
    const unit = 1 / (Math.sqrt(length) || 1);
    for (let k = 0; k < 4; k++) turns[i * 4 + k]! *= unit;
  }
  const number = (k: number): number =>
    ((data[a + CLIP_BONES * 4 + k]! * (1 - share) + data[b + CLIP_BONES * 4 + k]! * share) / FULL) *
    range;
  pelvis[0] = number(0) * flip;
  pelvis[1] = number(1);
  pelvis[2] = number(2);
  way[0] = number(3) * flip;
  way[1] = number(4);
}

/** Only the way of a moment: how far the body has gone to its left and ahead, hip heights. */
export function wayAt(
  { clips, data, range }: FightClips,
  name: FightClipName,
  timeS: number,
  mirrored: boolean,
): [number, number] {
  const { first, frames, durationS } = clips[name];
  const at = Math.max(0, Math.min(1, timeS / durationS)) * (frames - 1);
  const low = Math.min(frames - 2, Math.floor(at));
  const a = first + low * FRAME + FRAME - 2;
  const number = (k: number): number =>
    ((data[a + k]! + (data[a + FRAME + k]! - data[a + k]!) * (at - low)) / FULL) * range;
  return [number(0) * (mirrored ? -1 : 1), number(1)];
}

/** Whether a foot of the clip stands at that time. */
export function stands(clip: FightClip, side: Side, timeS: number, mirrored: boolean): boolean {
  const foot = mirrored ? (side === 'l' ? 'r' : 'l') : side;
  if (clip.loop) return true;
  return clip.planted[foot].some(([from, to]) => timeS >= from && timeS <= to);
}

const MIRRORED: Record<Limb, Limb> = {
  hand_l: 'hand_r',
  hand_r: 'hand_l',
  foot_l: 'foot_r',
  foot_r: 'foot_l',
  calf_l: 'calf_r',
  calf_r: 'calf_l',
};
export const limbOf = (strike: ClipStrike, mirrored: boolean): Limb =>
  mirrored ? MIRRORED[strike.limb] : strike.limb;
