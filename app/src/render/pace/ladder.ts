// The ladder of the governor: resolution, rate and the features that have registered, each at its
// place. Pure.
import type { PaceFeature } from './features';
import type { Rung } from './governor';

/** Shares of the full resolution, and when they come. */
const PIXEL_RUNGS = [
  { share: 0.85, priority: 20 },
  { share: 0.72, priority: 50 },
  { share: 0.6, priority: 80 },
] as const;
/** Share of a frame that does not depend on the resolution. */
const FIXED_SHARE = 0.3;
/** A display faster than this shows every second or third refresh before anything else goes, ms. */
const FAST_DISPLAY_MS = 12;
const SMOOTH_MS = 1000 / 60;
const EVEN_MS = 1000 / 30;
const RATE_FIRST = 0;
const RATE_LAST = 90;
/** Steps of one feature follow each other at this distance. */
const STEP_PRIORITY = 15;

/** Refreshes per frame so that a frame lasts at least about `ms`. */
export const divisorFor = (ms: number, displayMs: number): number =>
  Math.max(1, Math.round(ms / displayMs));

export type LadderRung = Rung & {
  /** Share of the resolution from this rung on. */
  pixels?: number;
  feature?: PaceFeature;
};

export function buildLadder(
  features: readonly PaceFeature[],
  displayMs: number,
  frameMs: number,
): { rungs: LadderRung[]; divisor: number } {
  const divisor = divisorFor(frameMs, displayMs);
  const same = (cost: number): number => cost;
  const rungs: LadderRung[] = [];
  if (displayMs * divisor < FAST_DISPLAY_MS)
    rungs.push({
      name: '60 fps',
      priority: RATE_FIRST,
      divisor: divisorFor(SMOOTH_MS, displayMs),
      after: same,
    });
  let before = 1;
  for (const { share, priority } of PIXEL_RUNGS) {
    const factor = FIXED_SHARE + (1 - FIXED_SHARE) * (share / before) ** 2;
    before = share;
    rungs.push({
      name: `pixels ${share}`,
      priority,
      pixels: share,
      after: cost => cost * factor,
    });
  }
  for (const feature of features) {
    if (!feature.savesMs) continue;
    for (let step = 0; step < feature.steps; step++)
      rungs.push({
        name: feature.name,
        priority: feature.priority + step * STEP_PRIORITY,
        feature,
        after: cost => cost - feature.savesMs,
      });
  }
  if (displayMs * divisor < EVEN_MS * 0.9)
    rungs.push({
      name: '30 fps',
      priority: RATE_LAST,
      divisor: divisorFor(EVEN_MS, displayMs),
      after: same,
    });
  return { rungs: rungs.sort((a, b) => a.priority - b.priority), divisor };
}

/** Share of the resolution on a level of the ladder. */
export function pixelsAt(rungs: readonly LadderRung[], level: number): number {
  let share = 1;
  for (let i = 0; i < level; i++) share = rungs[i]!.pixels ?? share;
  return share;
}

/** Step of a feature on a level of the ladder. */
export function stepAt(rungs: readonly LadderRung[], level: number, feature: PaceFeature): number {
  let step = 0;
  for (let i = 0; i < level; i++) if (rungs[i]!.feature === feature) step++;
  return step;
}
