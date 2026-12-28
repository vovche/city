// Everything that is drawn together with the pages of the town, or that listens to its tiles. One
// line per feature; a file of its own (`page-<feature>.ts`) does the work.
import type { WorldSource } from '../render/world';
import { createDayCycle } from './day-cycle';
import { addPageCars } from './page-cars';
import type { PageCity } from './page-city';
import { startCover } from './page-cover';
import { growForest } from './page-forest';
import { addHeroes } from './page-heroes';
import { startProps } from './page-props';
import { startFarLand } from './page-horizon';
import { addPageNight } from './page-night';
import { startSkyPicture } from './page-sky';
import { startStars } from './page-stars';
import { showSwatches } from './page-swatches';
import { startThings } from './page-things';
import { startWater } from './page-water';
import { startGroundMap } from './page-yards';
import type { Session } from './session';
import type { WorldChunkManifest } from './world-chunks';

/** Before the first tile. What takes long loads behind the game and joins when it is ready. */
export async function addPageLayers(
  s: Session,
  city: PageCity,
  source: WorldSource,
  manifest: WorldChunkManifest,
): Promise<void> {
  const sky = startSkyPicture(s, city);
  startStars(s, city);
  // Before the ground of the town, which asks for the car models.
  addPageCars(s, city);
  const groundMap = startGroundMap(s, city);
  const tops = growForest(s, city, manifest);
  startWater(s, city, manifest.vegetation, tops);
  startCover(s, city, source, manifest.vegetation);
  startProps(s, city);
  // Sheds, benches, swings, stops: they join what the street furniture has begun to break.
  startThings(s, city, groundMap);
  // Landmarks: full models near the player instead of the light ones in the tiles.
  addHeroes(s, city, source.heroes ?? []);
  startFarLand(s, city);
  const night = addPageNight(s, city);
  s.dayCycle = createDayCycle(s, city, sky, night);
  s.onDispose(() => (s.dayCycle = null));
  await showSwatches(s, city);
}
