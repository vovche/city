// Joins the far land with the session: heights from drive.json, a place in the pass, news of tiles.
import { loadDriveData } from '../drive/drive-data';
import { BARE_WOODS_FROM_M, WOODS_FROM_M } from '../render/city/horizon/hand-over';
import type { HeightGrid } from '../render/city/horizon/land-grid';
import { createLandLayer } from '../render/city/horizon/land-layer';
import type { PageCity } from './page-city';
import type { Session } from './session';
import { AT_HOME } from './town';

interface Grid extends Omit<HeightGrid, 'heights'> {
  heights: number[][];
}
const flat = ({ x0, z0, cell, n, heights }: Grid): HeightGrid => ({
  x0,
  z0,
  cell,
  n,
  heights: Float32Array.from(heights.flat()),
});

/** `?horizon=off` leaves it out, for measurements; `?horizon=pink` shows what is not covered. */
async function layFarLand(s: Session, { renderer, onTile }: PageCity): Promise<void> {
  const wish = new URLSearchParams(location.search).get('horizon');
  if (wish === 'off' || s.contextLost) return;
  const drive = (await loadDriveData(`${s.cityRoot}/drive.json`)) as {
    terrain: Grid;
    regionTerrain?: Grid;
  };
  if (!drive.regionTerrain || s.contextLost) return;
  const shown = new Map<string, readonly [number, number, number, number]>();
  // No tiles lie round a small town: land that sinks under its edge would leave a trench there.
  // It is cut out exactly under the shown tiles instead.
  let holes = new Float32Array();
  const land = createLandLayer({
    context: renderer.context,
    graphicsLost: s.graphicsLost.signal,
    region: flat(drive.regionTerrain),
    city: flat(drive.terrain),
    // Until the package plants the woods of the region, nothing stands there to hand over from.
    woodsFrom: [WOODS_FROM_M[s.quality.get()], BARE_WOODS_FROM_M],
    pink: wish === 'pink',
    cutouts: () => s.survey?.landCutouts() ?? holes,
    show: texture => renderer.setMap('uLandMap', texture),
    onReady: renderer.openEnd,
    onProblem: message => console.warn(message),
  });
  renderer.add(land);
  renderer.context.memory.add('layers', 'далекі краєвиди', () => land.bytes);
  if (!AT_HOME) {
    onTile((id, tile) => {
      if (tile) shown.set(id, tile.page.bounds);
      else shown.delete(id);
      holes = Float32Array.from([...shown.values()].flat());
    });
    return;
  }
  onTile((id, tile) => {
    const before = shown.get(id);
    if (before) land.cover(before, -1);
    if (tile) {
      shown.set(id, tile.page.bounds);
      land.cover(tile.page.bounds, 1);
    } else shown.delete(id);
  });
}

/** Loads behind the game: the town does not wait for it. */
export function startFarLand(s: Session, city: PageCity): void {
  layFarLand(s, city).catch((error: unknown) => {
    if (!s.contextLost) console.warn('far land:', error);
  });
}
