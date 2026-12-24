// Full landmark models on the pages of the town: which ones the map package has, and where the
// detailed station of the art library stands.
import { createHeroClient } from '../render/city/heroes/hero-client';
import { createHeroFade } from '../render/city/heroes/hero-fade';
import { HERO_LOD } from '../render/city/heroes/hero-names';
import { createHeroes, type HeroModel } from '../render/city/heroes/heroes';
import type { PageThing } from '../render/city/page-format';
import type { HeroEntry } from '../render/hero-lod';
import { artUrl, parseCatalog } from '../render/okh-art/catalog';
import { parseSite } from '../render/okh-art/model-sites';
import { SITE_PREFIX } from '../render/okh-art/names';
import type { PageCity } from './page-city';
import type { Session } from './session';

const STATION = SITE_PREFIX + 'station/';
const MB = 1024 * 1024;
/** GPU memory of all full models together, and the factor of their distances, by quality. */
const ROOM = {
  medium: { limitBytes: 64 * MB, reachScale: 1 },
  high: { limitBytes: 128 * MB, reachScale: 1.4 },
} as const;

const toModel = ({ id, fullUrl, fullBytes, triangles, position, yaw }: HeroEntry): HeroModel => ({
  id,
  light: HERO_LOD + id,
  url: fullUrl,
  bytes: fullBytes,
  triangles,
  place: { x: position[0], y: position[1], z: position[2], yaw },
});

/**
 * The railway station of a map package that has no landmark of its own there: the tile marks the
 * place, the art library holds the model. Private houses stay as the tiles draw them.
 */
async function stationModel(things: readonly PageThing[]): Promise<HeroModel | null> {
  for (const { kind, id } of things) {
    const site = kind === 'site' ? parseSite(id) : null;
    if (site?.kind !== 'station') continue;
    const answer = await fetch(artUrl('catalog.json'));
    if (!answer.ok) throw new Error(`${answer.status} ${answer.url}`);
    const { url, triangles } = parseCatalog(await answer.json()).objects.station.lods[0]!;
    const { x, y, z } = site.position;
    // Where the matrix takes +x.
    const yaw = Math.atan2(site.matrix.m[2]!, site.matrix.m[0]!);
    return { id: 'station', light: id, url: artUrl(url), triangles, place: { x, y, z, yaw } };
  }
  return null;
}

/** Phones keep the light versions in the tiles. */
export function addHeroes(s: Session, city: PageCity, entries: readonly HeroEntry[]): void {
  const quality = s.quality.get();
  if (quality === 'low') return;
  const heroes = createHeroes({
    renderer: city.renderer,
    client: createHeroClient(),
    fade: createHeroFade(city.renderer.context),
    heightAt: (x, z) => s.collision?.heightAt(x, z) ?? 0,
    onProblem: message => console.warn(message),
    ...ROOM[quality],
  });
  heroes.add(entries.map(toModel));
  city.renderer.add(heroes.layer);
  let station = false;
  city.onTile((id, tile) => {
    const things = tile && tile.page.things;
    heroes.setTile(id, things);
    if (station || !things?.some(thing => thing.id.startsWith(STATION))) return;
    station = true;
    stationModel(things).then(
      model => model && heroes.add([model]),
      error => console.warn(`Вокзал: ${String(error)}`),
    );
  });
  s.heroStates = heroes.states;
}
