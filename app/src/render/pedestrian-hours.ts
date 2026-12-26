// Who is out at which hour: fewer people in the evening and at night, no minors late at night. Pure.
import type { PeopleCategory } from './avatars/people-variants';
import { personRoll } from './pedestrian-traits';

export type CrowdHour = 'day' | 'dusk' | 'night';

/** Share of the daytime crowd that is out. */
const PEOPLE_SHARE: Record<CrowdHour, number> = { day: 1, dusk: 0.7, night: 0.35 };
/** Share of the minors who would be out by day. */
const MINOR_SHARE: Record<CrowdHour, number> = { day: 1, dusk: 0.35, night: 0 };
const MINORS: ReadonlySet<PeopleCategory> = new Set(['girl', 'boy', 'teenGirl', 'teenBoy']);
/** Nearer than this nobody leaves, even behind the back, m. */
const LEAVE_BEYOND_M = 15;
/** Cosine to the view direction under which somebody is certainly off the screen. */
const BEHIND_COS = -0.1;
/** Further than this anybody may go, m. */
const FAR_M = 90;
const SALT = 91;

export const isMinor = (category: PeopleCategory): boolean => MINORS.has(category);

export const crowdAtHour = (target: number, hour: CrowdHour): number =>
  Math.round(target * PEOPLE_SHARE[hour]);

/** Whether the newcomer number `id` may be a child or a teenager at this hour. */
export const minorMayAppear = (id: number, hour: CrowdHour): boolean =>
  MINOR_SHARE[hour] === 1 || personRoll(id, SALT) < MINOR_SHARE[hour];

/** Whether somebody may be taken away without the viewer seeing it. */
export function mayLeaveUnseen(dx: number, dz: number, viewerYaw: number): boolean {
  const distance = Math.hypot(dx, dz);
  if (distance > FAR_M) return true;
  const ahead = -dx * Math.sin(viewerYaw) - dz * Math.cos(viewerYaw);
  return distance > LEAVE_BEYOND_M && ahead < BEHIND_COS * distance;
}
