// Joins the forest with the session: it loads behind the game and gives the crashes its trunks.
import type { TreeTops } from '../render/city/water/tree-tops';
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
): Promise<TreeTops | null> | undefined {
  if (isOff()) return;
  const closing = new AbortController();
  s.onDispose(() => closing.abort());
  // The worker sends the heights before finishing the forest. Packages with binary
  // vegetation and failed loads leave the water free to read its own file.
  return new Promise(resolve => {
    if (vegetation) resolve(null);
    startForest({
      scene: s.scene,
      onTops: resolve,
      renderer,
      root: s.cityRoot,
      world,
      vegetation,
      quality: s.quality.get(),
      signal: closing.signal,
      planted: schoolPlanting(),
    }).then(
      forest => {
        resolve(null); // A file without the list of species sent no crowns.
        s.standingTrees = forest.standing;
        s.zp.setForest(forest.treesInBox);
        if (typeof window !== 'undefined') Object.assign(window, { __forest: forest });
      },
      error => {
        resolve(null);
        if (!closing.signal.aborted) console.error('forest:', error);
      },
    );
  });
}
