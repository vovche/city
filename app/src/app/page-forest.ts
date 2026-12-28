// Joins the forest with the session: it loads behind the game and gives the crashes its trunks.
import { startForest } from '../render/forest/start-forest';
import { schoolPlanting } from '../site/school-planting';
import type { PageCity } from './page-city';
import type { Session } from './session';
import type { WorldChunkManifest } from './world-chunks';

/** `?zpOff=forest` leaves the trees out, for measurements. */
const isOff = (): boolean =>
  (new URLSearchParams(location.search).get('zpOff') ?? '').split(',').includes('forest');

export function growForest(
  s: Session,
  { renderer }: PageCity,
  { world = '', vegetation }: WorldChunkManifest,
): void {
  if (isOff()) return;
  const closing = new AbortController();
  s.onDispose(() => closing.abort());
  startForest({
    scene: s.scene,
    renderer,
    root: s.cityRoot,
    world,
    vegetation,
    quality: s.quality.get(),
    signal: closing.signal,
    planted: schoolPlanting(),
  }).then(
    forest => {
      s.standingTrees = forest.standing;
      s.zp.setForest(forest.treesInBox);
      if (typeof window !== 'undefined') Object.assign(window, { __forest: forest });
    },
    error => {
      if (!closing.signal.aborted) console.error('forest:', error);
    },
  );
}
