// From app: bun tools/bench-corridor-navigation.ts. Use the same script on both revisions.
import { corridorAtlas, corridorSettlement } from '../src/app/corridor-navigation';
import type { CorridorStreetData } from '../src/app/corridor-streets';
import { planSigns } from '../src/app/corridor-signs';
import { surveyPackages } from '../src/app/survey-catalog';
import { createStreetLocator } from '../src/drive/street-locator';

const WARMUP = 3;
const BATCHES = 9;
function measure(run: () => unknown) {
  const samples = [];
  let result;
  for (let i = 0; i < WARMUP + BATCHES; i++) {
    const start = performance.now();
    result = run();
    const ms = performance.now() - start;
    if (i >= WARMUP) samples.push(ms);
  }
  const medianMs = samples.sort((a, b) => a - b)[BATCHES >> 1]!;
  return { medianMs, checksum: Bun.hash(JSON.stringify(result)).toString(16) };
}

const views = Object.values(corridorAtlas).flatMap(atlas => atlas.route);
const signs = Object.entries(surveyPackages).map(([id, pack]) => ({
  id,
  ...measure(() => planSigns(id, pack.name)),
}));
const labels = measure(() => views.map(([x, z]) => corridorSettlement(x, z)));
// Include construction in both runs so a lazy index also pays for every visited band.
const streetFile = Bun.file(new URL('../src/app/corridor-streets.json', import.meta.url));
const streetData = (await streetFile.exists())
  ? ((await streetFile.json()) as CorridorStreetData)
  : null;
const streets = Object.entries(corridorAtlas).flatMap(([name, atlas]) => {
  // On earlier revisions the atlas itself contained the street rows.
  const rows = streetData ? streetData[name] : 'streets' in atlas && atlas.streets;
  if (!Array.isArray(rows)) throw new Error(`Missing streets for ${name}`);
  return rows as CorridorStreetData[string];
});
const points = streets.flatMap(([, path]) => path);
const destination = views.at(-1)!;
const firstStreet = measure(() => createStreetLocator({ streets }).nearest(...destination));
const allStreets = measure(() => {
  const locator = createStreetLocator({ streets });
  return points.map(([x, z]) => locator.nearest(x!, z!));
});
console.log(
  JSON.stringify({
    views: views.length,
    labels,
    signs,
    points: points.length,
    firstStreet,
    allStreets,
  }),
);
