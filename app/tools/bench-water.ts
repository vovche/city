// From app/ after map:pull, run bun tools/bench-water.ts.
// For V8: bun build tools/bench-water.ts --target=node --outfile=../.cache/water.mjs
// then node ../.cache/water.mjs. Use the same runner, engine and map across revisions.
// Query timings cover live surface lookups and writing results. Add --plants to also replay
// the spawn shoreline and time plant planning alone. Both exclude setup, file I/O and hashing.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { PAGE_REACH, planPages } from '../src/app/page-policy';
import type { WorldChunkManifest } from '../src/app/world-chunks';
import type { WorldJson } from '../src/app/world-json';
import type { DriveSurface } from '../src/drive/drive';
import { createWaterField } from '../src/drive/water-field';
import type { HeightfieldMeta } from '../src/render/city-heightfield';
import { buildPage, type BuiltPage } from '../src/render/city/page-build';
import { createGroundHeights } from '../src/render/city/water/drawn-ground';
import { planPlants } from '../src/render/city/water/plant-planner';
import { createShoreField, type ShoreRect } from '../src/render/city/water/shore-field';

const root = 'public/okhtyrka/';
const { chunks, world } = JSON.parse(
  readFileSync(root + 'chunks.json', 'utf8'),
) as WorldChunkManifest;
const { spawn } = JSON.parse(readFileSync(root + 'world.json', 'utf8')) as WorldJson;
const { roads } = JSON.parse(readFileSync(root + 'drive.json', 'utf8')) as DriveSurface;
if (!roads) throw Error('Missing roads');
const focus = { ...spawn, vx: 0, vz: 0, lookX: 0, lookZ: 0, height: 0 };
const pages = chunks.map(({ id, bounds }) => {
  if (!bounds) throw Error(`Missing bounds for ${id}`);
  return { id, bounds };
});
const { load } = planPages(pages, new Map(), focus, PAGE_REACH.high);
const field = createWaterField();
const shore: number[] = [];
type Tile = Pick<BuiltPage, 'heights' | 'water'> & { id: string; exact: boolean };
const replay: Tile[] | null = process.argv.includes('--plants') ? [] : null;
let wetTiles = 0;
await MeshoptDecoder.ready;
for (const { id, variant } of load) {
  const { bounds, glb, far } = chunks.find(chunk => chunk.id === id)!;
  const file = variant === 'near' ? glb : (far?.glb ?? glb);
  if (!/^[a-z0-9_-]+\.glb$/i.test(file)) throw Error(`Invalid tile filename ${file}`);
  const bytes = new Uint8Array(readFileSync(root + file)).buffer;
  const { water, heights } = await buildPage(bytes, MeshoptDecoder, {
    id,
    variant,
    trim: true,
    bounds: bounds!,
  });
  replay?.push({ id, water, heights, exact: variant === 'near' });
  if (!water) continue;
  field.installPreparedTile!(id, water);
  wetTiles++;
  // Ten probes at 10 cm intervals across each wet triangle's centre.
  const t = water.triangles;
  for (let i = 0; i < t.length; i += 9) {
    const x = (t[i]! + t[i + 3]! + t[i + 6]!) / 3;
    const z = (t[i + 2]! + t[i + 5]! + t[i + 8]!) / 3;
    for (let k = -5; k < 5; k++) shore.push(x + k * 0.1, z - k * 0.1);
  }
}
console.log(JSON.stringify({ world, tiles: load.length, wetTiles }));

function measure(scene: string, points: number[]) {
  const probes = Float64Array.from(points);
  const levels = new Float64Array(points.length / 2);
  const times: number[] = [];
  for (let pass = 0; pass < 9; pass++) {
    const start = performance.now();
    for (let i = 0; i < levels.length; i++)
      levels[i] = field.surfaceAt(probes[2 * i]!, probes[2 * i + 1]!) ?? NaN;
    if (pass >= 2) times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  const sha256 = createHash('sha256').update(levels).digest('hex');
  const hits = levels.filter(Number.isFinite).length;
  console.log(JSON.stringify({ scene, queries: levels.length, hits, p50Ms: times[3], sha256 }));
}

// Run and drive along the streets within 1 km of spawn, at 3 and 15 m/s at 60 Hz.
const radiusM = 1000;
for (const speed of [3, 15]) {
  const points: number[] = [];
  for (const [, road] of roads)
    for (let i = 1; i < road.length; i++) {
      const [x, z] = road[i - 1]!,
        [nextX, nextZ] = road[i]!;
      const dx = nextX! - x!,
        dz = nextZ! - z!;
      const steps = Math.ceil(Math.hypot(dx, dz) / (speed / 60));
      for (let k = 0; k < steps; k++) {
        const px = x! + (k / steps) * dx,
          pz = z! + (k / steps) * dz;
        if (Math.hypot(px - focus.x, pz - focus.z) < radiusM) points.push(px, pz);
      }
    }
  measure(`roads ${speed} m/s`, points);
}
measure('water', shore);

// Match water-worker's generated shore updates, including later redraws of lake banks.
if (replay) {
  const { size, x0, z0, width } = JSON.parse(
    readFileSync(root + 'heightfield.json', 'utf8'),
  ) as HeightfieldMeta;
  const ground = createGroundHeights();
  const drawn = createShoreField({ size, x0, z0, texelM: width / size }, ground.at);
  const digest = createHash('sha256');
  let totalMs = 0,
    patches = 0;

  const plan = (rect: ShoreRect) => {
    const start = performance.now();
    const planned = planPlants(drawn, rect, ground.at);
    totalMs += performance.now() - start;
    patches += planned.length;
    for (const { column, row, plants, floaters } of planned) {
      digest.update(`${column} ${row} ${plants.byteLength} ${floaters.byteLength}\n`);
      digest.update(new Uint8Array(plants));
      digest.update(floaters);
    }
  };

  for (const { id, water, heights, exact } of replay) {
    const changed = heights && ground.set(id, heights, exact) ? heights : null;
    const rect = drawn.addTile(id, water);
    if (rect) plan(rect);
    if (!changed) continue;
    const { x0: minX, z0: minZ, stepM, side } = changed;
    const reach = stepM * (side - 1);
    const bounds = { minX, minZ, maxX: minX + reach, maxZ: minZ + reach };
    for (const more of drawn.redraw(bounds, rect && id)) plan(more);
  }
  console.log(JSON.stringify({ scene: 'plants', patches, totalMs, sha256: digest.digest('hex') }));
}
