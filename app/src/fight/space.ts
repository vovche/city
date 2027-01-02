// Room in the ring: the ropes give the fighters back, and no body stands in another one. Pure.
import type { FightClips } from './clips';
import type { Corner, FightEvent } from './events';
import { ahead, stands, type Fighter } from './fighter';
import { MOVES } from './moves';
import { HIP_M } from './strikes';

/** Half the side of the ring inside the ropes, m. */
export const RING_HALF_M = 3.3;
/** Standing bodies never come closer than this, m. */
export const CLOSEST_M = 0.64;
/** Nobody stands on somebody who lies or gets up, m. */
const ROOM_M: Partial<Record<Fighter['phase'], number>> = {
  air: 0.6,
  down: 0.95,
  out: 1,
  rise: 0.85,
};
/** A leg needs its length: this much more than the recording reaches, and the most, m. */
const KICK = { moreM: 0.05, mostM: 1.05 };
/** The wind-up is over so long before the blow, s. */
const WIND_UP_S = 0.14;
/** The feet make the room in steps of this length a frame, m. */
const GIVE_WAY_M = 0.035;
/** Ropes give back a part of the speed. */
const ROPES = { back: 0.35, loudFrom: 1.2, reelF: 12 };

function roomOf(clips: FightClips, { phase, move, spent, clipS }: Fighter): number {
  if (!move || phase !== 'attack' || !MOVES[move].kick) return ROOM_M[phase] ?? CLOSEST_M;
  const { clip, roomM } = MOVES[move];
  const strike = clips.clips[clip].strikes[spent];
  if (roomM && spent === 0 && strike && clipS < strike.timeS - WIND_UP_S) return roomM;
  return strike
    ? Math.max(CLOSEST_M, Math.min(KICK.mostM, strike.place[2] * HIP_M + KICK.moreM))
    : CLOSEST_M;
}

/** Keeps a fighter in the ring; the ropes throw back whoever is thrown into them. */
export function inside(fighter: Fighter, corner: Corner, events: FightEvent[]): void {
  for (const axis of ['x', 'z'] as const) {
    const over = Math.abs(fighter[axis]) - RING_HALF_M;
    if (over <= 0) continue;
    fighter[axis] = Math.sign(fighter[axis]) * RING_HALF_M;
    const push = axis === 'x' ? 'pushX' : 'pushZ';
    const speed = Math.abs(fighter[push]);
    if (fighter[push] * fighter[axis] <= 0) continue;
    fighter[push] *= -ROPES.back;
    if (speed < ROPES.loudFrom) continue;
    events.push({ type: 'ropes', who: corner, x: fighter.x, z: fighter.z, speed });
    if (fighter.phase === 'reel') fighter.lastsF += ROPES.reelF;
  }
}

/** Moves the two apart when a body or a leg has no room. Somebody who lies is not pushed about. */
export function apart(clips: FightClips, [a, b]: readonly [Fighter, Fighter]): void {
  if (a.phase === 'hold' || b.phase === 'hold') return;
  const least = Math.max(roomOf(clips, a), roomOf(clips, b));
  let dx = b.x - a.x;
  let dz = b.z - a.z;
  let gap = Math.hypot(dx, dz);
  if (gap >= least) return;
  if (gap < 1e-4) [dx, dz, gap] = [...ahead(a.yaw), 1];
  const short = least - Math.min(gap, least);
  const give =
    Math.min(short, stands(a) && stands(b) && gap < CLOSEST_M ? short : GIVE_WAY_M) / gap;
  const ofA = stands(a) ? (stands(b) ? 0.5 : 1) : stands(b) ? 0 : 0.5;
  a.x -= dx * give * ofA;
  a.z -= dz * give * ofA;
  b.x += dx * give * (1 - ofA);
  b.z += dz * give * (1 - ofA);
}
