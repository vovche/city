// B4: builds src/build/tile-budget-index.json from the published Okhtyrka package.
//   bun tools/city-tile-budget-index.ts [--package public/okhtyrka] [--budgets path] [--check]
// Reads only the JSON chunk of each near city GLB (no geometry decode), chunks.json, world.version,
// drive.json (for the delta coefficients) and budgets.json (tier low). Deterministic: the same
// package gives the same file. --check exits 1 when the committed index differs.
import { readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  parseTileBudgetIndex,
  TILE_BUDGET_FORMAT,
  TILE_BUDGET_VERSION,
  type TileBudgetIndex,
  type TileBudgetTile,
  type TileFamily,
} from '../src/build/tile-budget-types';
import { glbHeaderStats, type GlbStats } from './city-tile-budget-glb';

const TIER = 'low';
const CITY_ID = /^(\d+)_(\d+)$/;
/** build_data.py FENCE_SPAN (8.5 m): 2 panel + 4 post triangles per span. */
const FENCE_TRIANGLES_PER_SPAN = 6;
const FENCE_SPAN_M = 8.5;
/** A package building at most this large counts as a private house for the `private` zone. */
const PRIVATE_HOUSE_MAX_M2 = 250;
/** Road polylines are cut into pieces of at most this length before tile assignment. */
const ROAD_STEP_M = 10;
/** Tiles lighter than this are too empty to measure bytes per triangle. */
const BYTES_PER_TRIANGLE_MIN_TRIANGLES = 10_000;
/** Assumed fill of a parking/square/park polygon (two triangles per vertex). */
const ZONE_TRIANGLES_PER_VERTEX = 2;

const args = Bun.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const OUT = flag('--out') ?? 'src/build/tile-budget-index.json';
const pkg = flag('--package') ?? 'public/okhtyrka';
const budgetsPath = flag('--budgets') ?? '../map/budgets.json';

const json = async (path: string) => JSON.parse(await readFile(path, 'utf8'));
const round = (v: number, digits = 4) => Number(v.toPrecision(digits));
const median = (values: number[]) => {
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

const world = (await readFile(join(pkg, 'world.version'), 'utf8')).trim();
const manifest = await json(join(pkg, 'chunks.json'));
if (manifest.world !== world)
  throw Error(`chunks.json world ${manifest.world} differs from world.version ${world}`);
const budgets = await json(budgetsPath);
const tier = budgets.tiers?.[TIER];
if (budgets.format !== 'city.budgets' || !tier) throw Error('Unexpected budgets.json');

const city = (manifest.chunks as { id: string; glb: string; bytes: number; triangles: number }[])
  .filter(c => CITY_ID.test(c.id))
  .sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
const tileSize: number = manifest.tileSize;
const grid: number = manifest.grid;
const half = (grid * tileSize) / 2;
const origin: [number, number] = [-half, -half];
const tileOf = (x: number, z: number) =>
  `${Math.floor((x - origin[0]) / tileSize)}_${Math.floor((z - origin[1]) / tileSize)}`;

const stats = new Map<string, GlbStats>();
const tiles: TileBudgetTile[] = [];
for (const chunk of city) {
  const path = join(pkg, chunk.glb);
  const s = await glbHeaderStats(path, (await stat(path)).size);
  // The index must describe exactly what budgets.py reads; a mismatch means a stale package.
  if (s.bytes !== chunk.bytes || s.triangles !== chunk.triangles)
    throw Error(`${chunk.id}: GLB ${s.bytes} B/${s.triangles} tr ≠ chunks.json`);
  const [, col, row] = CITY_ID.exec(chunk.id)!;
  stats.set(chunk.id, s);
  const families =
    (s.family.building ? 'b' : '') + (s.family.road ? 'r' : '') + (s.family.fence ? 'f' : '');
  tiles.push({
    id: chunk.id,
    col: Number(col),
    row: Number(row),
    bytes: s.bytes,
    triangles: s.triangles,
    meshes: s.meshes,
    families,
  });
}

// Package content per tile for the least-squares coefficients (fit through the origin).
const drive = await json(join(pkg, 'drive.json'));
const area = new Map<string, number>();
const roadM = new Map<string, number>();
const houses: number[] = [];
for (const b of drive.buildings as number[][]) {
  let twice = 0;
  for (let i = 0; i < 4; i++)
    twice += b[2 * i]! * b[(2 * i + 3) % 8]! - b[(2 * i + 2) % 8]! * b[2 * i + 1]!;
  const a = Math.abs(twice) / 2;
  const key = tileOf((b[0]! + b[2]! + b[4]! + b[6]!) / 4, (b[1]! + b[3]! + b[5]! + b[7]!) / 4);
  area.set(key, (area.get(key) ?? 0) + a);
  if (a <= PRIVATE_HOUSE_MAX_M2) houses.push(a);
}
for (const [, pts] of drive.roads as [string, [number, number][]][])
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1]!,
      [bx, bz] = pts[i]!;
    const length = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.ceil(length / ROAD_STEP_M));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      const key = tileOf(ax + (bx - ax) * t, az + (bz - az) * t);
      roadM.set(key, (roadM.get(key) ?? 0) + length / n);
    }
  }

function fit(x: (id: string) => number, family: TileFamily) {
  let xy = 0,
    xx = 0;
  const ys: number[] = [];
  for (const t of tiles) {
    const y = stats.get(t.id)!.family[family];
    xy += x(t.id) * y;
    xx += x(t.id) ** 2;
    ys.push(y);
  }
  const k = xy / xx;
  const mean = ys.reduce((s, v) => s + v, 0) / ys.length;
  let res = 0,
    tot = 0;
  tiles.forEach((t, i) => {
    res += (ys[i]! - k * x(t.id)) ** 2;
    tot += (ys[i]! - mean) ** 2;
  });
  return { k: round(k), r2: round(1 - res / tot, 2) };
}
// The average for the whole city overprices existing simple houses in quiet neighbourhoods.
// Apportion the known building family per tile for removals and moves. New objects have no stock.
for (const t of tiles) {
  const footprint = area.get(t.id) ?? 0;
  if (footprint > 0)
    t.bakedBuildingTrianglesPerM2 = round(stats.get(t.id)!.family.building / footprint, 8);
}
const building = fit(id => area.get(id) ?? 0, 'building');
const road = fit(id => roadM.get(id) ?? 0, 'road');
const fenceTotal = tiles.reduce((s, t) => s + stats.get(t.id)!.family.fence, 0);
const bytesPerTriangle = round(
  median(
    tiles
      .filter(t => t.triangles >= BYTES_PER_TRIANGLE_MIN_TRIANGLES)
      .map(t => (t.bytes - stats.get(t.id)!.imageBytes) / t.triangles),
  ),
  3,
);
const familyMeshes = Object.fromEntries(
  (['building', 'road', 'fence'] as const).map(f => [
    f,
    median(tiles.map(t => stats.get(t.id)!.familyMeshes[f]).filter(n => n > 0)),
  ]),
) as Record<TileFamily, number>;

const index: TileBudgetIndex = {
  format: TILE_BUDGET_FORMAT,
  version: TILE_BUDGET_VERSION,
  world,
  origin,
  tileSize,
  grid,
  limits: {
    tier: TIER,
    bytes: tier.tileNearBytesMax,
    triangles: tier.tileNearTrianglesMax,
    meshes: null,
    estimated: tier.estimated === true,
    budgetsVersion: budgets.version,
  },
  model: {
    bytesPerTriangle,
    buildingTrianglesPerM2: building.k,
    roadTrianglesPerM: road.k,
    fenceTrianglesPerM: round(FENCE_TRIANGLES_PER_SPAN / FENCE_SPAN_M, 3),
    privateHouseAreaM2: round(median(houses), 3),
    privateFenceTrianglesPerPlot: round(fenceTotal / houses.length, 3),
    zoneTrianglesPerVertex: ZONE_TRIANGLES_PER_VERTEX,
    familyMeshes,
    sources: {
      base: `GLB JSON headers of ${tiles.length} near city tiles, equal to chunks.json`,
      bytesPerTriangle: `median (bytes − images) / triangles, tiles ≥ ${BYTES_PER_TRIANGLE_MIN_TRIANGLES} tr`,
      buildingTrianglesPerM2: `least squares over ${tiles.length} tiles vs drive.json footprints, R² ${building.r2}`,
      roadTrianglesPerM: `least squares over ${tiles.length} tiles vs drive.json road length, R² ${road.r2}`,
      fenceTrianglesPerM: `build_data.py constant: ${FENCE_TRIANGLES_PER_SPAN} tr per ${FENCE_SPAN_M} m span`,
      private: `buildings ≤ ${PRIVATE_HOUSE_MAX_M2} m² (${houses.length}); fence triangles per house`,
      zoneTrianglesPerVertex: 'assumed, not calibrated',
      trees: 'instanced from trees.json (OKH_INSTANCED_TREES): no tile cost',
    },
  },
  tiles,
};
if (!parseTileBudgetIndex(index)) throw Error('Generated index does not validate');

if (args.includes('--check')) {
  const current = existsSync(OUT) ? await json(OUT) : null;
  if (JSON.stringify(current) !== JSON.stringify(index)) {
    console.error(`${OUT} is stale for ${world}: run bun tools/city-tile-budget-index.ts`);
    process.exit(1);
  }
  console.log(`${OUT} matches ${world}`);
} else {
  await Bun.write(OUT, JSON.stringify(index, null, 2) + '\n');
  console.log(`${OUT}: ${tiles.length} tiles of ${world}`);
}
console.log(JSON.stringify(index.model, null, 2));
