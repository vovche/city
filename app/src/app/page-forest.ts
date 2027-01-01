// Joins the forest with the session: it loads behind the game and gives the crashes its trunks.
import { parkPlanting } from '../site/knezha-park/planting';
import type { TreeTops } from '../render/city/water/tree-tops';
import { startForest } from '../render/forest/start-forest';
import { schoolPlanting } from '../site/school-planting';
import type { PageCity } from './page-city';
import type { Session } from './session';
import { AT_HOME } from './town';
import type { WorldChunkManifest } from './world-chunks';

/** `?zpOff=forest` leaves the trees out, for measurements. */
const isOff = (): boolean =>
  (new URLSearchParams(location.search).get('zpOff') ?? '').split(',').includes('forest');

export function growForest(
  s: Session,
  { renderer }: PageCity,
  { world = '', vegetation }: WorldChunkManifest,
): Promise<TreeTops | null> | undefined {
  const lost = s.graphicsLost.signal;
  if (isOff() || lost.aborted) return;
  const closing = new AbortController();
  const close = () => closing.abort();
  lost.addEventListener('abort', close, { once: true });
  s.onDispose(() => {
    lost.removeEventListener('abort', close);
    close();
  });
  // Both map formats can share crowns. A failed load leaves water free to read the file.
  return new Promise(resolve => {
    startForest({
      scene: s.scene,
      onTops: resolve,
      renderer,
      root: s.cityRoot,
      world,
      vegetation,
      quality: s.quality.get(),
      signal: closing.signal,
      planted: AT_HOME ? [...schoolPlanting(), ...parkPlanting()] : [],
      conifers: AT_HOME,
    }).then(
      forest => {
        resolve(null); // A file without the list of species sent no crowns.
        if (!forest || closing.signal.aborted) return;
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
