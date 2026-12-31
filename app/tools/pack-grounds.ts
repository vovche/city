// Writes public/assets/ground/grounds.json: areas with a use of their own (schools, markets, yards of
// garages) for map packages that bring no grounds.json. From the OpenStreetMap extracts of the map
// (ODbL, named in the credits of the game). Run: bun app/tools/pack-grounds.ts
import { worldRoot } from '../../scripts/world-paths';
import { mkdirSync, writeFileSync } from 'node:fs';

const LAT0 = 50.3115386;
const LON0 = 34.8868923;
const M_PER_LAT = 110574;
const M_PER_LON = 111320 * Math.cos((LAT0 * Math.PI) / 180);
/** Smaller areas change nothing in the picture, m2. */
const SMALLEST_M2 = 60;

interface Way {
  type: string;
  id: number;
  tags?: Record<string, string>;
  geometry?: ({ lat: number; lon: number } | null)[];
}

function kindOf(tags: Record<string, string>): string | null {
  const { amenity, leisure, landuse, building } = tags;
  if (building === 'garages') return 'garages';
  if (amenity === 'kindergarten') return 'kindergarten';
  if (amenity === 'school' || amenity === 'college') return building ? null : 'school';
  if (amenity === 'parking') return 'parking';
  if (leisure === 'playground') return 'playground';
  if (amenity === 'marketplace') return 'market';
  if (landuse === 'retail' && /инок/.test(tags.name ?? '')) return 'market';
  if (landuse === 'industrial' || landuse === 'farmyard') return 'farmyard';
  if (landuse === 'orchard') return 'orchard';
  return null;
}

/**
 * Paved by the game itself: under the summer café and the kvass barrel of Armiiska street
 * (tools/things/cafe.ts), and under the stalls at the corner of Batiuka street (tools/things/fair.ts).
 */
const PLAZAS = [
  [
    273.3, 908, 283.4, 909.9, 284.8, 902.8, 287.7, 903.3, 288.2, 900.8, 279.3, 899.2, 278.5, 903.7,
    274.2, 902.9,
  ],
  [651.4, 1081.7, 647.5, 1080.3, 660.6, 1046.4, 648, 1042.5, 649.2, 1038.6, 665.9, 1043.9],
];

const root = new URL('../../', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
const seen = new Set<number>();
const grounds: { kind: string; points: number[] }[] = [];
for (const file of ['map/inputs/osm.json', 'map/region-inputs/osm-region.json']) {
  const { elements } = (await Bun.file(`${worldRoot}/${file}`).json()) as { elements: Way[] };
  for (const { type, id, tags, geometry } of elements) {
    const kind = type === 'way' && tags && geometry ? kindOf(tags) : null;
    if (!kind || seen.has(id)) continue;
    seen.add(id);
    const points = geometry!.flatMap(place =>
      place
        ? [
            Math.round((place.lon - LON0) * M_PER_LON * 10) / 10,
            Math.round((LAT0 - place.lat) * M_PER_LAT * 10) / 10,
          ]
        : [],
    );
    // The last corner repeats the first one.
    if (points[0] === points.at(-2) && points[1] === points.at(-1)) points.splice(-2);
    let doubled = 0;
    for (let i = 0; i < points.length; i += 2) {
      const next = (i + 2) % points.length;
      doubled += points[i]! * points[next + 1]! - points[next]! * points[i + 1]!;
    }
    if (points.length >= 6 && Math.abs(doubled) / 2 >= SMALLEST_M2) grounds.push({ kind, points });
  }
}
for (const points of PLAZAS) grounds.push({ kind: 'plaza', points });
mkdirSync(root + 'app/public/assets/ground', { recursive: true });
const text = JSON.stringify(grounds).replaceAll('},{', '},\n{') + '\n';
writeFileSync(root + 'app/public/assets/ground/grounds.json', text);
const counts: Record<string, number> = {};
for (const { kind } of grounds) counts[kind] = (counts[kind] ?? 0) + 1;
console.log(grounds.length, 'areas,', text.length, 'bytes', counts);
