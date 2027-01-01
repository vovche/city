// Starts the ground map (yards, gardens, trodden earth) for the town as pages.
import { createGroundMap, type GroundMap } from '../render/city/ground-map/ground-map';
import type { PageCity } from './page-city';
import type { Session } from './session';
import { AT_HOME, TOWN } from './town';
import type { WorldJson } from './world-json';

/** Areas of the present map package; a new package brings a list of its own. */
const GROUNDS_URL = '/assets/ground/grounds.json';
/** Houses the map generator placed by itself: they have a fence and a gate. */
const PLACED = /^infill\//;

/** New packages name their files in world.json. */
interface YardFiles {
  plots?: string;
  grounds?: string;
}

export function startGroundMap(s: Session, { renderer }: PageCity): GroundMap {
  const json = s.world!.json as WorldJson & YardFiles;
  const ids = Array.isArray(json.buildingIds) ? (json.buildingIds as unknown[]) : [];
  const inPackage = (file: string | undefined) => (file ? `${s.cityRoot}/${file}` : null);
  const map = createGroundMap(
    renderer.context,
    {
      driveUrl: `${s.cityRoot}/drive.json`,
      plotsUrl: inPackage(json.plots),
      groundsUrl: inPackage(json.grounds) ?? (AT_HOME ? GROUNDS_URL : null),
      fenced: Uint32Array.from(
        ids.flatMap((id, row) => (typeof id === 'string' && PLACED.test(id) ? [row] : [])),
      ),
      skipRails: TOWN.highDeckM !== undefined,
    },
    message => console.warn(message),
  );
  renderer.setMap('uGroundMap', map.texture);
  renderer.add(map);
  return map;
}
