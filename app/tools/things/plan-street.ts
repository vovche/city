// Writes public/assets/things/street.json: what stands in the streets, squares and fields of a map
// package that has no list of things of its own. Run it again after a change of the map (a unit test
// compares `world` with the map), or benches stand in the roads that moved:
//   bun tools/things/plan-street.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { LibraryJson } from '../../src/render/city/things/library-types';
import { onHighway } from './highway';
import { furnishBlocks, furnishLand, furnishPlaces, type Ground, type HouseRow } from './places';
import { createSite } from './site';
import { furnishStreets, type Road } from './streets';
import { scanTown } from './town-scan';

const PUBLIC = join(import.meta.dir, '../../public');
const read = <T>(path: string): T => JSON.parse(readFileSync(join(PUBLIC, path), 'utf8')) as T;

const library = read<LibraryJson>('assets/things/things.json');
const drive = read<{
  buildings: HouseRow[];
  roads: Road[];
  regionRoads: Road[];
  bridges: number[][];
}>('okhtyrka/drive.json');
const grounds = read<Ground[]>('assets/ground/grounds.json');

const site = createSite(await scanTown(join(PUBLIC, 'okhtyrka')), library);
furnishPlaces(site, grounds);
furnishBlocks(site, drive.buildings);
furnishStreets(site, drive.roads);
furnishLand(
  site,
  [...drive.roads, ...drive.regionRoads].map(([, axis]) => axis),
);

onHighway(site.rows, drive.bridges, join(import.meta.dir, '../../../map/sources/embankments'));
const things = Object.fromEntries(Object.entries(site.rows).sort(([a], [b]) => (a < b ? -1 : 1)));
const world = readFileSync(join(PUBLIC, 'okhtyrka/world.version'), 'utf8').trim();
const text = `{"version":1,"world":${JSON.stringify(world)},"things":{\n${Object.entries(things)
  .map(([name, rows]) => `${JSON.stringify(name)}:${JSON.stringify(rows)}`)
  .join(',\n')}\n}}\n`;
writeFileSync(join(PUBLIC, 'assets/things/street.json'), text);
for (const [name, rows] of Object.entries(things)) console.log(name.padEnd(18), rows.length);
console.log(`${site.town.shelters.length} shelters of the map, ${text.length} bytes`);
