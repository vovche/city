// People whom a place keeps for itself, such as a fair: sellers and buyers who stand still until
// something disturbs them, and those who stroll along the stalls. They have a lane of their own and
// stay until the place sends them away. Pure.
import type { SimPed } from './pedestrian-sim';
import { personRoll } from './pedestrian-traits';

/** Strollers stop after so many metres, for so long, s. */
const STROLL_M = [4, 13] as const;
const PAUSE_S = [4, 13] as const;
/** Different answers for so many stops in a row; then they repeat. */
const STOPS = 32;
const SALT = { stroll: 200, pause: 240 };

/** Puts somebody there for good, turned to `yaw`. */
export function standAt(ped: SimPed, yaw: number): void {
  ped.stands = true;
  ped.walking = false;
  ped.yaw = ped.targetYaw = yaw;
  ped.mood.waitS = Infinity;
  ped.mood.faceYaw = yaw;
}

/** Two people who stand talk to each other. */
export function talkAcross(a: SimPed, b: SimPed): void {
  for (const [who, other] of [
    [a, b],
    [b, a],
  ] as const) {
    who.mood.company = 'chat';
    who.mood.partner = other.id;
  }
}

/** A blow, a car or a fright ends the standing: they walk about like the others from then on. */
function keepStanding(ped: SimPed, partner: SimPed | undefined): void {
  const { mood } = ped;
  if (ped.knock || ped.deed || ped.hurryS > 0) {
    ped.stands = false;
    mood.waitS = 0;
    mood.faceYaw = null;
    mood.company = 'none';
  } else if (mood.company === 'chat' && !(partner?.stands && partner.mood.company === 'chat'))
    mood.company = 'none';
}

const between = ([from, to]: readonly [number, number], roll: number): number =>
  from + (to - from) * roll;

/** Stops now and then to look at the stalls, which are to the right of the lane. */
function browse(ped: SimPed): void {
  const { id, mood, distanceWalked } = ped;
  const stops = (ped.stops ??= { count: 0, nextM: distanceWalked });
  if (mood.waitS > 0 || distanceWalked < stops.nextM) return;
  const n = stops.count++ % STOPS;
  stops.nextM = distanceWalked + between(STROLL_M, personRoll(id, SALT.stroll + n));
  if (!n) return;
  mood.waitS = between(PAUSE_S, personRoll(id, SALT.pause + n));
  mood.faceYaw = Math.atan2(ped.laneZ, -ped.laneX);
}

/** Once a step, before anything else moves them. */
export function stepKept(ped: SimPed, partner: SimPed | undefined): void {
  if (ped.stands) keepStanding(ped, partner);
  else if (!ped.knock && !ped.deed && ped.hurryS <= 0) browse(ped);
}
