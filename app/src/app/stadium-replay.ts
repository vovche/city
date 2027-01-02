// Shows a recorded match on the stadium while somebody is near enough to see it.
import type { Goal } from '../game/goal-shot';
import { seasonNow } from '../season/state';
import type { Session } from './session';

interface Match {
  frame(now: number, practice: boolean): void;
  dispose(): void;
}

const WATCH_M = 180;

export function createStadiumReplay(s: Session) {
  let pending: AbortController | null = null;
  let match: Match | undefined;
  let winter = false;
  function drop() {
    pending?.abort();
    pending = null;
    match?.dispose();
    match = undefined;
  }
  s.onDispose(drop);
  return (goal: Goal | null, practice: boolean) => {
    const eye = s.scene.activeCamera?.globalPosition;
    if (
      !goal ||
      !eye ||
      s.site ||
      Math.hypot(eye.x - goal.x, eye.y - goal.y, eye.z - goal.z) > WATCH_M ||
      s.surfaceIndex.heightAt(goal.x, goal.z) === null
    )
      return drop();
    // Football by summer, hockey by winter; the season may change while somebody watches.
    if (winter !== seasonNow.winter) drop();
    winter = seasonNow.winter;
    if (!pending) {
      pending = new AbortController();
      const { signal } = pending;
      const load: Promise<Match | undefined> = winter
        ? import('./hockey-match').then(({ loadHockey }) => loadHockey(s, goal, signal))
        : import('./stadium-match').then(({ loadMatch }) => loadMatch(s, goal, signal));
      void load
        .then(result => {
          if (signal.aborted) result?.dispose();
          else match = result;
        })
        .catch(error => {
          if (!signal.aborted) console.warn('Stadium replay:', error);
        });
    }
    match?.frame(Date.now(), practice);
  };
}
