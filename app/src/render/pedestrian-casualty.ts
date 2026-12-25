// Somebody beaten down stays on the ground; the people round them run, stop to look, and one of
// them calls for help. No blood: they lie until an ambulance takes them. Pure.
import { interrupt } from './pedestrian-behaviour';
import { canFight, startle, type Spot } from './pedestrian-deeds';
import type { PeopleCategory } from './avatars/people-variants';
import type { SimPed } from './pedestrian-sim';

const SEEN_FROM_M = 10;
const LOOK_S = 20;

export function layDown(ped: SimPed, from: Spot): void {
  const far = Math.hypot(ped.x - from.x, ped.z - from.z) || 1;
  interrupt(ped.mood);
  ped.mood.company = 'none';
  ped.mood.follows = false;
  ped.deed = null;
  ped.hurryS = 0;
  ped.brave = false;
  // Stays where they are, whatever the crowd round the player does.
  ped.guest = true;
  ped.knock = {
    elapsedS: 0,
    dirX: (ped.x - from.x) / far,
    dirZ: (ped.z - from.z) / far,
    held: true,
  };
}

/** Returns who calls for help, if anybody stayed. */
export function alarm(
  victim: SimPed,
  from: Spot,
  people: Iterable<SimPed>,
  categoryOf: (ped: SimPed) => PeopleCategory,
): SimPed | null {
  let caller: SimPed | null = null;
  let nearest = SEEN_FROM_M;
  let turn = 0;
  for (const ped of people) {
    if (ped === victim || ped.officer || ped.knock || ped.deed || ped.brave) continue;
    const far = Math.hypot(ped.x - victim.x, ped.z - victim.z);
    if (far > SEEN_FROM_M) continue;
    // Children run away; grown people run or stay, every other one.
    if (!canFight(categoryOf(ped)) || turn++ % 2 === 0) {
      startle(ped, from);
      continue;
    }
    ped.mood.waitS = LOOK_S;
    ped.mood.faceYaw = Math.atan2(ped.x - victim.x, ped.z - victim.z);
    ped.mood.company = 'none';
    ped.mood.follows = false;
    if (far < nearest) [caller, nearest] = [ped, far];
  }
  return caller;
}
