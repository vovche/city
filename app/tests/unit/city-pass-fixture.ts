// A pass over a GL that draws nothing, with 40 copies of the invented tile in it.
import type { CityContext } from '../../src/render/city/city-layer';
import { createCityPass, type PassTextures } from '../../src/render/city/city-pass';
import type { GroundMaps } from '../../src/render/city/ground/ground-maps';
import { packPage } from '../../src/render/city/page-pack';
import { boxAround, type PageStore, type StoredPage } from '../../src/render/city/page-store';
import { placePage } from '../../src/render/city/page-uniforms';
import { planThings } from '../../src/render/city/page-things';
import { createPageView } from '../../src/render/city/page-view';
import { fakeGl } from './city-fake-gl';
import { BOUNDS, inventedTile } from './city-page-fixture';

export const PAGES = 40;

export function fakePass(gl = fakeGl()) {
  const source = inventedTile();
  const page = packPage(source, planThings(source.parts), {
    id: 'a',
    variant: 'near',
    bounds: BOUNDS,
  });
  const shown = new Map<string, StoredPage>();
  for (let i = 0; i < PAGES; i++) {
    const bounds: typeof page.bounds = [BOUNDS[0] + i * 9, BOUNDS[1], BOUNDS[2] + i * 9, BOUNDS[3]];
    shown.set(`${i}`, {
      ...page,
      ...placePage({ ...page, bounds }, 0),
      bounds,
      box: boxAround(page.boxes),
      holes: new Uint32Array(0),
    } as unknown as StoredPage);
  }
  const problems: string[] = [];
  const context = {
    gl,
    frame: { bind: () => undefined, connect: () => undefined },
    lean: false,
    programs: [],
    scans: [],
  } as unknown as CityContext;
  const made = createCityPass(context, { shown } as unknown as PageStore, {
    ground: { bind: () => undefined } as unknown as GroundMaps,
    onProblem: message => void problems.push(message),
  });
  const view = Object.assign(createPageView(), { smallReach: 500, reachPerMetre: 400 });
  view.eye[1] = 3;
  return { made, view, problems, context };
}
export const textures = new Proxy({}, { get: () => null }) as PassTextures;
