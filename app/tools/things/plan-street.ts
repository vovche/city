// Writes public/assets/things/street.json: what stands in the streets, squares and fields of a map
// package that has no list of things of its own. Run it again after a change of the map (a unit test
// compares `world` with the map), or benches stand in the roads that moved:
//   bun tools/things/plan-street.ts
import { worldRoot } from '../../../scripts/world-paths';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import type { LibraryJson } from '../../src/render/city/things/library-types';
import { EQUIPMENT } from '../../src/render/city/things/equipment';
import { furnishCafes } from './cafe';
import { furnishCargo, type Land } from './cargo';
import { furnishEquipment } from './equipment';
import { furnishFair } from './fair';
import { furnishPump } from './pump';
import { onHighway } from './highway';
import { furnishBlocks, furnishLand, furnishPlaces, type Ground, type HouseRow } from './places';
import { applyReviewedLayout, checkReviewedLayout } from './reviewed';
import { furnishSculptures } from './sculptures';
import { createSite } from './site';
import { furnishStreets, type Road } from './streets';
import { scanTown } from './town-scan';

const PUBLIC = join(import.meta.dir, '../../public');
// A side-by-side run must never replace the installed plan, even through a symlink.
const { values } = parseArgs({
  args: process.argv.slice(2),
  options: { map: { type: 'string' }, out: { type: 'string' } },
});
if (values.map !== undefined && (!values.map || !values.out))
  throw Error('--map requires a candidate directory and a fresh --out file');
const map = values.map ?? join(PUBLIC, 'okhtyrka');
const world = readFileSync(join(map, 'world.version'), 'utf8').trim();
if (!world || JSON.parse(readFileSync(join(map, 'chunks.json'), 'utf8')).world !== world)
  throw Error('Mismatched street map and chunks');
const read = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;

const library = read<LibraryJson>(join(PUBLIC, 'assets/things/things.json'));
const drive = read<{
  buildings: HouseRow[];
  cars: number[][];
  roads: Road[];
  regionRoads: Road[];
  bridges: number[][];
}>(join(map, 'drive.json'));
const grounds = read<Ground[]>(join(PUBLIC, 'assets/ground/grounds.json'));

Object.assign(library.things, EQUIPMENT);
const site = createSite(await scanTown(map), library);
furnishPlaces(site, grounds);
furnishBlocks(site, drive.buildings);
furnishStreets(site, drive.roads);
applyReviewedLayout(site);
furnishLand(
  site,
  [...drive.roads, ...drive.regionRoads].map(([, axis]) => axis),
);

onHighway(site.rows, drive.bridges, join(worldRoot, 'map/sources/embankments'));
furnishEquipment(site);
const osm = JSON.parse(readFileSync(join(worldRoot, 'map/inputs/osm.json'), 'utf8')) as {
  elements: Land[];
};
furnishCargo(site, drive, osm.elements);
furnishCafes(site);
furnishPump(site);
furnishSculptures(site);
furnishFair(site);
checkReviewedLayout(site);
const things = Object.fromEntries(Object.entries(site.rows).sort(([a], [b]) => (a < b ? -1 : 1)));
const text = `{"version":1,"world":${JSON.stringify(world)},"things":{\n${Object.entries(things)
  .map(([name, rows]) => `${JSON.stringify(name)}:${JSON.stringify(rows)}`)
  .join(',\n')}\n}}\n`;
if (values.out !== undefined) writeFileSync(values.out, text, { flag: 'wx' });
else writeFileSync(join(PUBLIC, 'assets/things/street.json'), text);
for (const [name, rows] of Object.entries(things)) console.log(name.padEnd(18), rows.length);
console.log(`${site.town.shelters.length} shelters of the map, ${text.length} bytes`);
