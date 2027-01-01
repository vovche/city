// Which towns the player can choose and which one the menu starts. The running game looks only at the
// address (town.ts); the last town played is kept for the start screen.
import { isStartPage } from './params';
import { OKHTYRKA, TOWN, townOf, TOWNS, type RoadTown, type Town } from './town';

declare const __MAP_PACKAGES__: readonly string[];

const KEY = 'bell.town';
/** Places that mean nothing in another town or at another start. */
const PLACES = ['route', 'at', 'freecam', 'drive'];

/** Packages of this release (tools/map-packages.ts). */
const PACKAGES: readonly string[] =
  typeof __MAP_PACKAGES__ === 'object' ? __MAP_PACKAGES__ : [OKHTYRKA.id];

/** Okhtyrka is always there; another town needs its map on the server. */
export const availableTowns = (packages = PACKAGES): readonly Town[] =>
  TOWNS.filter(town => town === OKHTYRKA || packages.includes(town.id));

export const availableRoads = (town: Town, packages = PACKAGES): readonly RoadTown[] =>
  (town.roads ?? []).filter(({ route }) => packages.includes(route));

function browserStorage(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

/** The town of the menu: the address wins over the last town; old invitations name no town. */
export function chosenTown(
  { search, hash }: { search: string; hash: string },
  last: string | null,
  packages = PACKAGES,
): Town {
  const asked = new URLSearchParams(search).has('city') || hash.startsWith('#room=');
  const id = asked ? townOf(search).id : last;
  return availableTowns(packages).find(town => town.id === id) ?? OKHTYRKA;
}

/** The town whose cover this page shows. */
export function pageTown(): Town {
  if (!isStartPage(location.pathname)) return TOWN;
  let last: string | null = null;
  try {
    last = browserStorage()?.getItem(KEY) ?? null;
  } catch {
    // Without storage the menu starts Okhtyrka.
  }
  return chosenTown(location, last);
}

export function rememberTown(storage: Pick<Storage, 'setItem'> | null, town = TOWN): void {
  try {
    storage?.setItem(KEY, town.id);
  } catch {
    // Storage is full or forbidden.
  }
}

/** The query for a town. `?city=classic` and `?city=pages` stay: they are Okhtyrka. */
export function townSearch(search: string, town: Town): string {
  const query = new URLSearchParams(search);
  if (townOf(search) !== town) {
    if (town === OKHTYRKA) query.delete('city');
    else query.set('city', town.id);
  }
  const text = query.toString();
  return text ? `?${text}` : '';
}

/** Link that starts a game in the town, or at its exit to a town down the road. */
export function townHref(href: string, town: Town, road?: RoadTown): string {
  const query = new URLSearchParams(href.split('?')[1] ?? '');
  for (const name of PLACES) query.delete(name);
  if (road) query.set('route', road.route);
  return `/drive${townSearch(query.toString(), town)}`;
}
