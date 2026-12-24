// A copy of the map package with new landmark models in it, to see them in the running game before
// the map is built anew:
//   bun tools/landmarks/preview.ts <models> <map package> <out> [id,id,…]
// `models` holds <group>/<id>/{model.glb,model_lod.glb,asset.json}. The copy shares unchanged files
// with the package by hard links, so it costs only the edited tiles; delete it as you like.
import { createHash } from 'node:crypto';
import {
  existsSync,
  linkSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { decodeMeshoptGlb } from '../../src/render/tile-decode';
import { readTile } from '../../src/render/city/page-source';
import {
  centroid,
  groundAlong,
  longAxis,
  outlineOf,
  type OsmElement,
  type Terrain,
} from './footprint';
import { editTile, type NewLandmark } from './tile-edit';

const MAP = resolve(import.meta.dir, '../../../map');
/** The socle ends at least this far under the lowest ground, m. */
const SOCLE_CLEAR_M = 0.3;
const HALF_TILE_M = 460;
/** Tells our own copies, which may be deleted, from everything else. */
const MARK = 'landmark-preview.txt';

const [models, packageDir, out, only] = process.argv.slice(2);
if (!models || !packageDir || !out) {
  console.error('usage: bun tools/landmarks/preview.ts <models> <map package> <out> [id,id,…]');
  process.exit(2);
}
const json = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;
const bytesOf = (path: string): ArrayBuffer => {
  const data = readFileSync(path);
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
};

function linkTree(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true }))
    if (entry.isDirectory()) linkTree(join(from, entry.name), join(to, entry.name));
    else if (!existsSync(join(to, entry.name)))
      linkSync(join(from, entry.name), join(to, entry.name));
}
/** Never writes through a hard link: the old name goes first. */
function replace(path: string, data: Uint8Array | string): void {
  rmSync(path, { force: true });
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, data);
}

/** Outlines the map adds to OpenStreetMap, then OpenStreetMap itself. */
function readElements(): Map<number, OsmElement> {
  const osm = json<OsmElement[] | { elements: OsmElement[] }>(join(MAP, 'inputs/osm.json'));
  const found = new Map<number, OsmElement>();
  for (const element of Array.isArray(osm) ? osm : osm.elements)
    if (element.type !== 'node') found.set(element.id, element);
  const own = join(MAP, 'sources/buildings');
  for (const file of readdirSync(own).filter(name => name.endsWith('.json'))) {
    const entry = json<OsmElement | OsmElement[]>(join(own, file));
    for (const element of [entry].flat()) if (element.id) found.set(element.id, element);
  }
  return found;
}

interface AssetFile {
  id: string;
  osm: { id: number };
  placement: { x: number; z: number; yaw: number; anchor: string };
}

await MeshoptDecoder.ready;
if (existsSync(out)) {
  if (!existsSync(join(out, MARK)))
    throw new Error(`${out} is not a preview: choose another folder`);
  rmSync(out, { recursive: true });
}
linkTree(packageDir, out);
writeFileSync(join(out, MARK), 'Copy of the map package with new landmark models.\n');
const elements = readElements();
const { terrain } = json<{ terrain: Terrain }>(join(packageDir, 'drive.json'));
const chunks = json<{
  chunks: {
    id: string;
    glb: string;
    centre: [number, number];
    bytes: number;
    far?: { glb: string; bytes: number };
  }[];
}>(join(packageDir, 'chunks.json'));
const heroes = json<{ format: 1; heroes: { id: string }[] }>(join(packageDir, 'heroes.json'));
const wanted = only ? new Set(only.split(',')) : null;
const byTile = new Map<string, NewLandmark[]>();

const folders = (path: string): string[] =>
  readdirSync(path, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name);
for (const group of folders(models))
  for (const name of folders(join(models, group))) {
    const folder = join(models, group, name);
    const files = ['asset.json', 'model.glb', 'model_lod.glb'].map(file => join(folder, file));
    if (!files.every(existsSync) || (wanted && !wanted.has(name))) continue;
    const asset = json<AssetFile>(files[0]!);
    const own = join(folder, 'source.json');
    const element = existsSync(own) ? json<OsmElement>(own) : elements.get(asset.osm.id);
    if (!element) {
      console.log(`${name}: no outline ${asset.osm.id}`);
      continue;
    }
    const outline = outlineOf(element);
    const [x, z] = centroid(outline);
    const yaw = longAxis(outline) + asset.placement.yaw;
    const light = bytesOf(files[2]!);
    const [low, high] = groundAlong(outline, terrain);
    const socle = Math.min(
      ...readTile(light).parts.map(({ positions }) =>
        positions.reduce((least, v, i) => (i % 3 === 1 ? Math.min(least, v) : least), 0),
      ),
    );
    const y = Math.min(high, low - socle - SOCLE_CLEAR_M);
    const place = { x, y, z, yaw };
    const full = readFileSync(files[1]!);
    const url = `heroes/${asset.id}.glb`;
    replace(join(out, url), full);
    heroes.heroes = heroes.heroes.filter(hero => hero.id !== asset.id);
    heroes.heroes.push({
      id: asset.id,
      position: [x, y, z],
      yaw,
      full: {
        url,
        bytes: full.length,
        sha256: createHash('sha256').update(full).digest('hex'),
        triangles: readTile(bytesOf(files[1]!)).parts.reduce((n, p) => n + p.indices.length / 3, 0),
      },
    } as { id: string });
    const tile = chunks.chunks.find(
      ({ glb, centre }) =>
        glb.startsWith('okhtyrka-') &&
        Math.abs(centre[0] - x) <= HALF_TILE_M &&
        Math.abs(centre[1] - z) <= HALF_TILE_M,
    );
    if (!tile) {
      console.log(`${name}: outside the town`);
      continue;
    }
    byTile.set(tile.id, [...(byTile.get(tile.id) ?? []), { id: asset.id, place, outline, light }]);
    const lift = high - y > 0.05 ? `, ${(high - y).toFixed(2)} m under the highest ground` : '';
    console.log(
      `${name}: tile ${tile.id}, ${x.toFixed(2)} ${y.toFixed(2)} ${z.toFixed(2)}, ` +
        `yaw ${yaw.toFixed(4)}, slope ${(high - low).toFixed(2)} m${lift}`,
    );
  }

for (const tile of chunks.chunks) {
  const landmarks = byTile.get(tile.id);
  if (!landmarks) continue;
  for (const file of [tile, ...(tile.far ? [tile.far] : [])]) {
    const source = await decodeMeshoptGlb(bytesOf(join(packageDir, file.glb)), MeshoptDecoder);
    const { glb, removed, added } = editTile(source, landmarks);
    replace(join(out, file.glb), glb);
    file.bytes = glb.length;
    console.log(`${file.glb}: ${landmarks.length} landmarks, -${removed} +${added} triangles`);
  }
}
replace(join(out, 'chunks.json'), JSON.stringify(chunks));
replace(join(out, 'heroes.json'), JSON.stringify(heroes));
replace(join(out, 'world.version'), `landmarks-${Date.now().toString(36)}`);
