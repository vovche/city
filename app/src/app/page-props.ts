// Lets the cars of the game break the street furniture of the pages: joins the tiles, the debris
// layer and the destruction.
import { BODIES } from '../destruction/broken-props';
import { createDebrisLayer } from '../render/city/debris/debris-layer';
import { createPagePropIndex } from '../render/city/debris/page-prop-index';
import { createPageTown } from '../render/city/debris/page-stage';
import type { PageCity } from './page-city';
import type { Session } from './session';

export function startProps(s: Session, { renderer, onTile }: PageCity): void {
  const layer = createDebrisLayer(renderer.context, {
    bodies: BODIES[s.quality.get()],
    refreshSun: renderer.refreshSun,
  });
  renderer.add(layer);
  const index = createPagePropIndex();
  onTile((id, tile) => {
    if (!tile) return index.remove(id);
    const { props, looks, bounds } = tile.page;
    index.put(id, {
      props,
      looks,
      middleX: (bounds[0] + bounds[2]) / 2,
      middleZ: (bounds[1] + bounds[3]) / 2,
    });
  });
  s.breakables = createPageTown(index, { layer, setHidden: renderer.setHidden });
}
