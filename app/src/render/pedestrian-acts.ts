// What people do with the whole body while they stand: talk with their hands, nod, think, and children
// dance. Who does what and when follows from their id and the time alone. No Babylon imports.
import type { CrowdPose } from './avatars/crowd-pose';
import type { ClipName, PeopleClips } from './avatars/people-clips';
import type { PeopleCategory } from './avatars/people-variants';
import { personRoll, type Habit } from './pedestrian-traits';

/** Time after which somebody may start something else, s. */
const TURN_S = 5.5;
const FADE_PER_S = 3.5;
const SALT = { shift: 50, act: 60, speaker: 61 };
/** Different questions for this many turns in a row; then the answers repeat. */
const TURNS = 24;

const SPEAK: readonly ClipName[] = ['talk', 'talk', 'talk', 'shrug', 'point'];
const LISTEN: readonly (ClipName | null)[] = ['nod_yes', null, 'think', 'nod_yes', null];
const ALONE: readonly (ClipName | null)[] = [null, 'think', null, null, 'shrug'];
const PLAY: readonly (ClipName | null)[] = [
  'dance_chicken',
  null,
  'six_seven',
  'jumping_jacks',
  null,
  'dance_charleston',
  'clap',
];
const YOUNG = new Set<PeopleCategory>(['girl', 'boy', 'teenGirl', 'teenBoy']);
/** Things that leave both hands and the back free to jump about. */
const FREE = new Set<Habit>(['plain', 'headphones', 'backpack']);

export interface Standing {
  id: number;
  category: PeopleCategory;
  habit: Habit;
  /** Stands still on their feet. */
  still: boolean;
  /** Id of the person they talk to, or null. */
  talksTo: number | null;
  waving: boolean;
  timeS: number;
}

const pick = <T>(list: readonly T[], roll: number): T => list[Math.floor(roll * list.length)]!;

/** The clip for this moment; null = just stands or walks. */
export function actOf(who: Standing): ClipName | null {
  const { id, category, habit, still, talksTo, waving, timeS } = who;
  if (!still) return null;
  const free = FREE.has(habit);
  const young = YOUNG.has(category);
  if (waving) return free ? (young ? 'wave_both' : 'wave') : null;
  if (talksTo !== null) {
    // Both sides of a talk count the same turns, so that one speaks and the other listens.
    const pair = Math.min(id, talksTo);
    const turn = Math.floor(timeS / TURN_S) % TURNS;
    const first = personRoll(pair, SALT.speaker + turn) < 0.5;
    const speaks = first === (id === pair);
    const roll = personRoll(id, SALT.act + turn);
    return speaks ? pick(SPEAK, roll) : pick(LISTEN, roll);
  }
  const turn = Math.floor(timeS / TURN_S + personRoll(id, SALT.shift)) % TURNS;
  return pick(young && free ? PLAY : ALONE, personRoll(id, SALT.act + turn));
}

/** Moves the pose into the wanted act; a new one starts when the old one has faded. */
export function stepAct(
  pose: CrowdPose,
  wanted: ClipName | null,
  clips: PeopleClips,
  dt: number,
): void {
  const { durationS, loop } = clips.clips[pose.act];
  pose.actS += dt;
  // The last moments of a gesture lead back to standing.
  const over = !loop && pose.actS > durationS - 1 / FADE_PER_S;
  if (wanted === pose.act && !over) {
    pose.actWeight = Math.min(1, pose.actWeight + dt * FADE_PER_S);
    return;
  }
  pose.actWeight = Math.max(0, pose.actWeight - dt * FADE_PER_S);
  if (pose.actWeight > 0) return;
  // The same gesture may be asked for again only after a rest.
  if (wanted === null) pose.actS = 0;
  else if (wanted !== pose.act) {
    pose.act = wanted;
    pose.actS = 0;
  }
}
