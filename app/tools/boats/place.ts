// Writes src/drive/boats.json from the river lines of the map:  bun tools/boats/place.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { placeBoats, type Point } from '../../src/drive/boat-spots';

const APP = resolve(import.meta.dirname, '../..');
/** The projection of the map generator (map/generator/build_region.py). */
const LAT0 = 50.3115386;
const LON0 = 34.8868923;
const M_PER_DEG_LAT = 110574;
const M_PER_DEG_LON = 111320 * Math.cos((LAT0 * Math.PI) / 180);
/** Boats stay this far inside the region, m. */
const HALF_MAP_M = 14_000;

interface Way {
  type: string;
  tags?: { waterway?: string; name?: string };
  geometry?: { lat: number; lon: number }[];
}

const map = JSON.parse(readFileSync(`${APP}/../map/inputs/osm.json`, 'utf8')) as {
  elements: Way[];
};
const rivers = new Map<string, Point[][]>();
for (const { type, tags, geometry } of map.elements) {
  if (type !== 'way' || tags?.waterway !== 'river' || !tags.name || !geometry) continue;
  const line = geometry.map(({ lat, lon }): Point => [
    (lon - LON0) * M_PER_DEG_LON,
    (LAT0 - lat) * M_PER_DEG_LAT,
  ]);
  rivers.set(tags.name, [...(rivers.get(tags.name) ?? []), line]);
}
const spots = placeBoats(rivers, HALF_MAP_M);
const rows = spots.map(spot => `  ${JSON.stringify(spot)}`).join(',\n');
writeFileSync(`${APP}/src/drive/boats.json`, `[\n${rows}\n]\n`);
console.log(spots.length, 'boats');
