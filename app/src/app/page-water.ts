// Starts the water of the town as pages: shores, ripples, reeds, what floats, rings around the
// player.
import { getHeightfieldState } from '../render/city-heightfield';
import { GROUND_KIND, type GroundKind } from '../render/city/ground-kinds';
import type { TreeTops } from '../render/city/water/tree-tops';
import type { Wader } from '../render/city/water/rings';
import { createCityWater } from '../render/city/water/water';
import type { PageCity } from './page-city';
import type { Session } from './session';

/** Where people walk and drive nothing wild grows. */
const BUILT_GROUND: ReadonlySet<GroundKind> = new Set([
  GROUND_KIND.path,
  GROUND_KIND.track,
  GROUND_KIND.paving,
  GROUND_KIND.asphalt,
]);

/** A car makes larger rings than a person. */
const CAR_RINGS = 2.4;

/** The player, while feet or wheels are under the water. */
function waderOf(s: Session): Wader | null {
  const pose = s.walkerOnRoad() ?? (s.driveActive ? s.drive?.pose() : null);
  if (!pose || !s.water) return null;
  const level = s.water.surfaceAt(pose.x, pose.z);
  if (level === null || pose.y > level) return null;
  return { x: pose.x, z: pose.z, level, strength: s.driveActive ? CAR_RINGS : 1 };
}

export function startWater(
  s: Session,
  city: PageCity,
  vegetation: string | undefined,
  tops?: Promise<TreeTops | null>,
): void {
  const lost = s.graphicsLost.signal;
  const heights = getHeightfieldState(s.scene);
  if (!heights || lost.aborted) return;
  const water = createCityWater({
    renderer: city.renderer,
    meta: heights.meta,
    tops,
    root: s.cityRoot,
    plants: `${s.cityRoot}/${vegetation ?? 'trees.json'}`,
    terrain: () => s.collision?.terrain ?? null,
    canGrow: (x, z) => !BUILT_GROUND.has(city.kindAt(x, z)),
    wader: () => waderOf(s),
    onProblem: message => console.warn(message),
  });
  city.onTile(water.tile, 'after-ground');
  lost.addEventListener('abort', water.dispose, { once: true });
  s.onDispose(() => {
    lost.removeEventListener('abort', water.dispose);
    water.dispose();
  });
}
