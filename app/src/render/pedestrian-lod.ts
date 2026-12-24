// Which pedestrians are drawn, how finely and how often they are posed. Pure.
import type { Lod } from './avatars/crowd-format';
import type { Quality } from './quality-levels';

export interface CrowdBudget {
  /** Most people around the viewer. */
  people: number;
  /** Full bodies: within this distance, m, and at most so many; 0 = their file is never fetched. */
  nearM: number;
  near: number;
  /** Bodies with faces and folds, then plain figures. */
  midM: number;
  mid: number;
}

export const CROWD_BUDGET: Record<Quality, CrowdBudget> = {
  low: { people: 32, nearM: 0, near: 0, midM: 20, mid: 8 },
  medium: { people: 48, nearM: 9, near: 4, midM: 34, mid: 16 },
  high: { people: 60, nearM: 14, near: 7, midM: 55, mid: 26 },
};

/** Whether the file with the full bodies (0.7 MB) is worth fetching. */
export const wantsNear = (quality: Quality): boolean => CROWD_BUDGET[quality].near > 0;

/** A figure keeps its level this much further out, so that nobody flickers on a border. */
const HYSTERESIS = 1.2;
/** Closer than this people are drawn whatever the camera looks at, m. */
const ALWAYS_M = 7;
/**
 * Cosine to the view direction under which nobody is on screen. The 70° camera sees 51° to the side
 * at 16:9 and 59° at 21:9; the rest of these 78° is turned through while newcomers wait for the list.
 */
const OFF_SCREEN_COS = 0.2;
/** Least time between two index lists (up to 1 MB each), s: when somebody appears, and otherwise. */
const APPEAR_REST_S = 0.1;
const LIST_REST_S = 0.4;

export function onScreen(ahead: number, distanceM: number): boolean {
  return distanceM < ALWAYS_M || ahead > OFF_SCREEN_COS * distanceM;
}

/** Whether to rebuild the index list, `ageS` after the last time. */
export function listDue(stale: boolean, appeared: boolean, ageS: number): boolean {
  return stale && ageS >= (appeared ? APPEAR_REST_S : LIST_REST_S);
}

/** Level of a person at a distance; `used` counts the finer levels already given out. */
export function levelFor(
  distanceM: number,
  drawn: Lod | null,
  used: { near: number; mid: number },
  budget: CrowdBudget,
  nearReady: boolean,
): Lod {
  const nearM = budget.nearM * (drawn === 0 ? HYSTERESIS : 1);
  if (nearReady && distanceM < nearM && used.near < budget.near) {
    used.near++;
    return 0;
  }
  const midM = budget.midM * (drawn === 0 || drawn === 1 ? HYSTERESIS : 1);
  if (distanceM < midM && used.mid < budget.mid) {
    used.mid++;
    return 1;
  }
  return 2;
}

/** Every how many frames somebody is posed again. */
export function poseEvery(distanceM: number, visible: boolean): number {
  if (!visible) return 8;
  return distanceM < 25 ? 1 : distanceM < 50 ? 2 : 4;
}
