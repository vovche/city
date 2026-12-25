// Writes src/calendar/spots.json: places beside roads for the quests of the calendar, in parts of
// Okhtyrka and the villages round it, out of the water (OSM) and reachable past fences and houses.
// Run after a map change: `bun tools/quest-spots.ts`.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { latLonToLocal } from '../src/app/geo';
import { placeSpots, type PoolSpot, type Spot } from '../src/calendar/placement';
import { createCityCollision } from '../src/drive/city-collision';
import { parseDriveSurface } from '../src/drive/drive';

/** Spots per area, and how far from its middle they may be, m. */
const PER_AREA = 8;
const AREA_M = 450;
/** Margin from a water line or shore, m; rivers drawn as lines are wider. */
const SHORE_M = 15;
const RIVER_M = 40;

/** Parts of the town: offsets from the spawn in the centre, m. */
const TOWN: [string, number, number][] = [
  ['Охтирка, центр', 0, 0],
  ['Охтирка, північ', 0, -1600],
  ['Охтирка, північний схід', 1400, -1300],
  ['Охтирка, схід', 1800, 0],
  ['Охтирка, південний схід', 1400, 1400],
  ['Охтирка, південь', 0, 1700],
  ['Охтирка, південний захід', -1400, 1400],
  ['Охтирка, захід', -1800, 0],
  ['Охтирка, північний захід', -1400, -1300],
];
const VILLAGES = [
  'Залужани',
  'Козятин',
  'Залісне',
  'Чернеччина',
  'Доброславівка',
  'Кардашівка',
  'Велике Озеро',
  'Манчичі',
  'Підлозіївка',
  'Мошенка',
  'Корабельське',
  'Піски',
];

const root = resolve(import.meta.dirname, '../..');
const read = (path: string) => JSON.parse(readFileSync(resolve(root, path), 'utf8'));

interface Geo {
  lat: number;
  lon: number;
}
interface Element {
  tags?: Record<string, string>;
  geometry?: Geo[];
  members?: { geometry?: Geo[] }[];
}

/** One water feature as segments; `area` ones also count what is inside them. */
interface Water {
  segments: [Spot, Spot][];
  area: boolean;
  margin: number;
}

function waterOf(element: Element): Water | null {
  const tags = element.tags ?? {};
  const area = tags.natural === 'water' || tags.natural === 'wetland' || !!tags.water;
  if (!area && !tags.waterway) return null;
  const lines = element.geometry
    ? [element.geometry]
    : (element.members ?? []).flatMap(m => (m.geometry ? [m.geometry] : []));
  const segments: [Spot, Spot][] = [];
  for (const line of lines) {
    const points = line.map(p => latLonToLocal(p.lat, p.lon));
    for (let i = 1; i < points.length; i++) segments.push([points[i - 1]!, points[i]!]);
  }
  return { segments, area, margin: tags.waterway === 'river' ? RIVER_M : SHORE_M };
}

const elements: Element[] = [
  ...read('map/inputs/osm.json').elements,
  ...read('map/region-inputs/osm-region.json').elements,
];
const water = elements.map(waterOf).filter(w => w !== null && w.segments.length > 0) as Water[];

function wet({ x, z }: Spot): boolean {
  return water.some(({ segments, area, margin }) => {
    let inside = false;
    for (const [a, b] of segments) {
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const length = dx * dx + dz * dz;
      const t = length ? Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / length)) : 0;
      if (Math.hypot(x - a.x - dx * t, z - a.z - dz * t) < margin) return true;
      if (area && a.z > z !== b.z > z && x < a.x + ((z - a.z) / dz) * dx) inside = !inside;
    }
    return inside;
  });
}

const surface = parseDriveSurface(read('app/public/okhtyrka/drive.json'));
const collision = createCityCollision(surface);
const roads = [...(surface.roads ?? []), ...(surface.regionRoads ?? [])];
const places: { name: string; kind: string; x: number; z: number }[] = read(
  'app/public/okhtyrka/world.json',
).places;

const areas: [string, Spot][] = [
  ...TOWN.map(([name, x, z]): [string, Spot] => [
    name,
    { x: surface.spawn.x + x, z: surface.spawn.z + z },
  ]),
  ...VILLAGES.map((name): [string, Spot] => {
    const place = places.find(p => p.kind === 'village' && p.name === name);
    if (!place) throw new Error(`No village ${name}`);
    return [name, place];
  }),
];

const pool: PoolSpot[] = [];
for (const [area, anchor] of areas) {
  const found = placeSpots(
    area,
    anchor,
    roads,
    PER_AREA,
    (x, z, radius) => collision.isClear(x, z, radius) && !wet({ x, z }),
    AREA_M,
  );
  console.log(area, found.length);
  for (const { x, z } of found) pool.push({ area, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 }); // prettier-ignore
}
writeFileSync(
  resolve(root, 'app/src/calendar/spots.json'),
  `[\n${pool.map(s => JSON.stringify(s)).join(',\n')}\n]\n`,
);
