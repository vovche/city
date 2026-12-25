// A passer-by who hears shooting nearby: screams and runs away along the pavement, or squats and
// waits it out. Children always run. Pure.
import type { PeopleCategory } from './avatars/people-variants';
import { canFight, cower, flee, startle, type Spot } from './pedestrian-deeds';
import type { SimPed } from './pedestrian-sim';
import { personRoll } from './pedestrian-traits';
import { PANIC_RADIUS_M } from '../police/panic';

/** Share of the grown people who squat instead of running. */
const COWER_SHARE = 0.4;
const SALT = 91;

/** `at`: the shooting, null when it is over. True when the person has just stopped cowering. */
export function panicStep(ped: SimPed, category: PeopleCategory, at: Spot | null): boolean {
  const near = at !== null && Math.hypot(ped.x - at.x, ped.z - at.z) <= PANIC_RADIUS_M;
  const kind = ped.deed?.kind;
  if (kind === 'cower') {
    if (near) return false;
    ped.deed = null;
    return true;
  }
  // A scene, a fall or a blow in flight is finished first.
  if (!near || kind === 'scene' || kind === 'tumble' || kind === 'stagger') return false;
  if (canFight(category) && personRoll(ped.id, SALT) < COWER_SHARE) ped.deed = cower();
  else if (ped.hurryS <= 0) startle(ped, at);
  else if (ped.hurryS < 1) flee(ped, at);
  return false;
}
