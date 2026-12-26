// Packs the star catalogue of the night sky from d3-celestial (BSD-3, src/sky/SOURCES.md):
//   bun tools/pack-stars.ts <folder with stars.6.json, starnames.json, constellations*.json>
import { join } from 'node:path';
import { CONSTELLATION_NAMES, STAR_NAMES } from './star-names-uk';

const MAGNITUDE_LIMIT = 5;

interface Feature<P, C> {
  id: string | number;
  properties: P;
  geometry: { coordinates: C };
}

const dir = process.argv[2];
if (!dir) throw new Error('Folder with the d3-celestial data is missing');
const read = async <T>(name: string): Promise<T> => (await Bun.file(join(dir, name)).json()) as T;
const features = async <P, C>(name: string): Promise<Feature<P, C>[]> =>
  (await read<{ features: Feature<P, C>[] }>(name)).features;

const degrees = (value: number): number => Math.round(((value + 360) % 360) * 1000) / 1000;
const round3 = (value: number): number => Math.round(value * 1000) / 1000;

const stars = (await features<{ mag: number; bv: string }, [number, number]>('stars.6.json'))
  .filter(star => star.properties.mag <= MAGNITUDE_LIMIT)
  .sort((a, b) => a.properties.mag - b.properties.mag);
const packed = stars.map(({ id, properties: { mag, bv }, geometry: { coordinates } }) =>
  [id, degrees(coordinates[0]), round3(coordinates[1]), mag, round3(Number(bv) || 0)].join(' '),
);

const named = await read<Record<string, { name: string }>>('starnames.json');
const names = stars.flatMap(({ id }) => {
  const english = named[id]?.name;
  return english ? [`${id}:${english}:${STAR_NAMES[english] ?? ''}`] : [];
});

const lines = await features<unknown, [number, number][][]>('constellations.lines.json');
const constellations = (await features<{ la: string }, unknown>('constellations.json')).flatMap(
  ({ id, properties: { la } }) => {
    const own = lines.filter(line => line.id === id).flatMap(line => line.geometry.coordinates);
    if (!own.length) return [];
    const paths = own.map(path =>
      path.map(([ra, dec]) => `${degrees(ra)},${round3(dec)}`).join(' '),
    );
    return [`${id}|${la}|${CONSTELLATION_NAMES[String(id)] ?? la}|${paths.join(';')}`];
  },
);

const file = (name: string, value: string): string =>
  `export const ${name} =\n  ${JSON.stringify(value).replaceAll("'", "\\'").replace(/^"|"$/g, "'")};\n`;
await Bun.write(
  join(import.meta.dir, '../src/sky/catalogue-data.ts'),
  '// Written by tools/pack-stars.ts from d3-celestial (BSD-3, SOURCES.md). Do not edit.\n' +
    '// Stars, brightest first: `hip ra dec mag bv`, J2000 degrees.\n' +
    file('STAR_DATA', packed.join(';')) +
    '// `hip:name:Ukrainian name`\n' +
    file('STAR_NAME_DATA', names.join(';')) +
    '// One per line: `id|Latin|Ukrainian|path;path`, a path is `ra,dec ra,dec`.\n' +
    file('CONSTELLATION_DATA', constellations.join('\n')),
);
console.log(
  `${packed.length} stars, ${names.length} names, ${constellations.length} constellations`,
);
