// Whether a blow reaches the other fighter and what it does to them. Pure.
import { limbOf, type FightClips } from './clips';
import type { FightEvent, Corner } from './events';
import { ahead, enter, stands, type Fighter } from './fighter';
import { MOVES, type Blow, type Effect } from './moves';

/** Hip height the recordings are measured with, m: both bodies reach equally far. */
export const HIP_M = 0.93;
/** From the joint that lands to the middle of the body it lands on, m. */
const DEPTH_M = 0.24;
/** What an arm or a leg still stretches to reach, m. */
const STRETCH_M = 0.13;
const SIDEWAYS_M = 0.4;
/** A blow counts from a little before the exact moment until a little after, s. */
const EARLY_S = 0.012;
const LATE_S = 0.045;
/** How high the hips are in somebody who lies, and how far from them a blow still reaches, m. */
export const LYING_M = 0.13;
const AIR_REACH_M = 0.85;
const AIR_SIDEWAYS_M = 0.7;
const MOST_JUGGLED = 5;
/** Later blows of a row hurt less. */
const ROW_SHARE = [1, 0.85, 0.7, 0.6, 0.5, 0.4, 0.35, 0.3];
const COUNTER_SHARE = 1.25;
const COUNTER_F = 7;
/** The world holds its breath when a blow lands, frames. */
const FREEZE_F = { guard: 4, light: 5, heavy: 9, last: 16 };
/** Speed upwards, m/s. */
const RISE: Record<Exclude<Effect, 'reel'>, number> = { launch: 4, fall: 1.5, spin: 2.4 };
const POP = 2.5;
const AIR_PUSH = 0.75;

export interface Landing {
  blow: Blow;
  to: Fighter;
  guarded: boolean;
  limb: ReturnType<typeof limbOf>;
}

/** What the move of `by` does to `to` in this very frame. */
export function strikeNow(clips: FightClips, by: Fighter, to: Fighter): Landing | null {
  if (by.phase !== 'attack' || !by.move) return null;
  const move = MOVES[by.move];
  const mirrored = move.mirrored ?? false;
  const strike = clips.clips[move.clip].strikes[by.spent];
  const blow = move.blows[by.spent];
  if (!strike || !blow || by.clipS < strike.timeS - EARLY_S) return null;
  const limb = limbOf(strike, mirrored);
  const reached = reaches(by, to, strike.place, mirrored) && !slips(to, blow);
  if (!reached) {
    if (by.clipS > strike.timeS + LATE_S) by.spent++;
    return null;
  }
  by.spent++;
  by.touched = true;
  return { blow, to, guarded: guards(to, blow), limb };
}

function reaches(by: Fighter, to: Fighter, place: readonly number[], mirrored: boolean): boolean {
  const air = to.phase === 'air';
  if (to.bounced && air) return false;
  if (air ? to.juggled >= MOST_JUGGLED : !stands(to) || to.phase === 'held') return false;
  const [sin, cos] = ahead(by.yaw);
  const dx = to.x - by.x;
  const dz = to.z - by.z;
  const along = dx * sin + dz * cos;
  const side = dx * cos - dz * sin - (place[0]! * (mirrored ? -1 : 1) * HIP_M) / 2;
  const far = place[2]! * HIP_M + DEPTH_M + STRETCH_M + (air ? DEPTH_M : 0);
  if (along < 0 || along > far || Math.abs(side) > (air ? AIR_SIDEWAYS_M : SIDEWAYS_M))
    return false;
  return !air || Math.abs(to.y + LYING_M - place[1]! * HIP_M) < AIR_REACH_M;
}

/** Goes over a crouched head. */
const slips = (to: Fighter, blow: Blow): boolean =>
  blow.level === 'high' && to.low && (to.phase === 'ready' || to.phase === 'guarding');

const guards = (to: Fighter, blow: Blow): boolean =>
  to.guard &&
  (to.phase === 'ready' || to.phase === 'guarding') &&
  (blow.level === 'low' ? to.low : !to.low);

/** Lands a blow; returns how long the world holds its breath, frames. */
export function land(
  { blow, to, guarded, limb }: Landing,
  by: Fighter,
  corner: Corner,
  events: FightEvent[],
): number {
  const { level, push, effect } = blow;
  const heavy = blow.heavy ?? false;
  const [x, z] = ahead(by.yaw);
  if (guarded) {
    enter(to, 'guarding', blow.guardF);
    to.pushX = x * push * 0.8;
    to.pushZ = z * push * 0.8;
    events.push({ type: 'guard', by: corner, limb, level, heavy });
    return FREEZE_F.guard;
  }
  const counter = to.phase === 'attack' && to.spent === 0;
  const share = ROW_SHARE[Math.min(to.taken, ROW_SHARE.length - 1)]!;
  const damage = Math.max(1, Math.round(blow.damage * share * (counter ? COUNTER_SHARE : 1)));
  to.health = Math.max(0, to.health - damage);
  to.taken++;
  to.takenDamage += damage;
  const ko = to.health === 0;
  const away = to.phase === 'air' ? AIR_PUSH : 1;
  to.pushX = x * push * away;
  to.pushZ = z * push * away;
  knock(to, ko && effect === 'reel' ? 'fall' : effect, blow.stunF + (counter ? COUNTER_F : 0));
  events.push({
    type: 'hit',
    by: corner,
    limb,
    level,
    effect,
    heavy,
    damage,
    row: to.taken,
    rowDamage: to.takenDamage,
    counter,
    ko,
  });
  return ko ? FREEZE_F.last : heavy ? FREEZE_F.heavy : FREEZE_F.light;
}

/** Makes somebody reel, fly or fall. */
export function knock(to: Fighter, effect: Effect, stunF: number): void {
  if (to.phase === 'air') {
    to.juggled++;
    to.vy = Math.max(to.vy * 0.4, POP - to.juggled * 0.2);
    return;
  }
  if (effect === 'reel') {
    const { low } = to;
    enter(to, 'reel', stunF);
    to.low = low;
    return;
  }
  enter(to, 'air');
  to.low = false;
  to.prone = effect === 'spin';
  to.vy = RISE[effect];
  // From where the hips are to where they will be on the floor.
  to.y = HIP_M - LYING_M;
  to.clipS = 0;
  to.bounced = false;
}
