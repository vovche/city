// Writes the plants of a finished package as `vegetation.bin`, four bytes each, and names the file in chunks.json.
// The game then reads it instead of trees.json. The plants are those the game itself makes of trees.json: the trees of
// the yards and the young trees of the woods are in the file too.
//
//   bun kamianets/pack_plants.mjs <package>
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { readHeights } from '../../../../app/src/drive/terrain-file.ts';
import { rowsOfOldFiles } from '../../../../app/src/render/forest/forest-data.ts';

const MAGIC = 0x31474556;
const HEAD_BYTES = 20;
/** 256 steps of 1/8 m: the game draws turn, variant and tone of a plant from its place in such steps. */
const CELL_M = 32;
const STEPS = 256;
const HEIGHT_STEP_M = 0.2;

/** The reader puts a plant half a step further, and its place then rounds to the same eighth of a metre. */
const stepOf = v => Math.round(v * 8) - 1;

export function packPlants(rows) {
  const placed = rows.map(row => ({ row, i: stepOf(row.x), j: stepOf(row.z) }));
  let [i0, j0, i1, j1] = placed.length ? [Infinity, Infinity, -Infinity, -Infinity] : [0, 0, 0, 0];
  for (const { i, j } of placed) {
    i0 = Math.min(i0, Math.floor(i / STEPS));
    j0 = Math.min(j0, Math.floor(j / STEPS));
    i1 = Math.max(i1, Math.floor(i / STEPS));
    j1 = Math.max(j1, Math.floor(j / STEPS));
  }
  const side = Math.max(i1 - i0, j1 - j0) + 1;
  const cellOf = ({ i, j }) => (Math.floor(j / STEPS) - j0) * side + Math.floor(i / STEPS) - i0;
  const cells = new Uint32Array(side * side);
  for (const plant of placed) cells[(plant.cell = cellOf(plant))]++;
  if (cells.some(n => n > 0xffff)) throw new Error('more than 65535 plants in one cell');
  placed.sort((a, b) => a.cell - b.cell);

  const count = placed.length;
  const planes = HEAD_BYTES + side * side * 2;
  const file = new Uint8Array(planes + count * 4);
  const view = new DataView(file.buffer);
  view.setUint32(0, MAGIC, true);
  view.setUint16(4, CELL_M, true);
  view.setUint16(6, side, true);
  view.setInt32(8, i0 * CELL_M, true);
  view.setInt32(12, j0 * CELL_M, true);
  view.setUint32(16, count, true);
  cells.forEach((n, c) => view.setUint16(HEAD_BYTES + c * 2, n, true));
  placed.forEach(({ row, i, j }, n) => {
    const height = Math.round(row.height / HEIGHT_STEP_M);
    if (!(height > 0 && height < 256) || row.species > 31 || row.look > 7)
      throw new Error(`a plant the file cannot hold: ${JSON.stringify(row)}`);
    file[planes + n] = i & (STEPS - 1);
    file[planes + count + n] = j & (STEPS - 1);
    file[planes + count * 2 + n] = height;
    file[planes + count * 3 + n] = row.species | ((row.look & 3) << 5) | (row.look & 4 ? 128 : 0);
  });
  return file;
}

/** Triangles x, z that the models of the town keep free: their floors, stairs and water; and the bare rings of site.json. */
function freeGround() {
  const map = fileURLToPath(new URL('../../../../world/cities/kamianets/map/', import.meta.url));
  const rings = JSON.parse(readFileSync(join(map, 'site.json'), 'utf8')).bare.map(item => item.ring);
  for (const group of readdirSync(join(map, 'assets'), { withFileTypes: true }).filter(d => d.isDirectory()))
    for (const model of readdirSync(join(map, 'assets', group.name))) {
      const file = join(map, 'assets', group.name, model, 'site.json');
      if (!existsSync(file)) continue;
      for (const t of JSON.parse(readFileSync(file, 'utf8')).clear ?? [])
        rings.push(t.flatMap((v, i) => (i % 2 ? [] : [[v, t[i + 1]]])));
    }
  return rings;
}

const inside = (ring, x, z) => {
  let odd = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[ax, az], [bx, bz]] = [ring[i], ring[j]];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd;
  }
  return odd;
};

/** Leaves out the trees that the game guesses for the yards where they stand in one of the rings; `known`: rows of trees.json, which stay. */
export function dropGuessed(rows, known, rings) {
  const key = (x, z) => `${x},${z}`;
  const stay = new Set(known.map(row => key(row[0], row[2])));
  const cells = new Map();
  for (const ring of rings) {
    const [xs, zs] = [0, 1].map(k => ring.map(p => p[k]));
    for (let i = Math.floor(Math.min(...xs) / 16); i <= Math.floor(Math.max(...xs) / 16); i++)
      for (let j = Math.floor(Math.min(...zs) / 16); j <= Math.floor(Math.max(...zs) / 16); j++)
        cells.set(key(i, j), [...(cells.get(key(i, j)) ?? []), ring]);
  }
  return rows.filter(
    ({ x, z }) =>
      stay.has(key(x, z)) ||
      !(cells.get(key(Math.floor(x / 16), Math.floor(z / 16))) ?? []).some(ring => inside(ring, x, z)),
  );
}

if (import.meta.main) {
  const city = process.argv[2];
  if (!city) throw new Error('usage: pack_plants.mjs <package>');
  const read = name => JSON.parse(readFileSync(join(city, name), 'utf8'));
  const chunks = read('chunks.json');
  const drive = read('drive.json');
  // After the step `heights` they are in a file of their own.
  if (drive.terrain.file) {
    const file = gunzipSync(readFileSync(join(city, drive.terrain.file.split('?')[0])));
    drive.terrain.heights = readHeights(new Uint8Array(file).buffer, drive.terrain.n);
  }
  const trees = read('trees.json');
  const all = rowsOfOldFiles({ world: chunks.world ?? '', trees }, drive);
  const rows = dropGuessed(all, trees.trees, freeGround());
  const file = packPlants(rows);
  writeFileSync(join(city, 'vegetation.bin'), file);
  // The game asks for the hedges of such a package; the hedges of this town are models of its tiles.
  writeFileSync(join(city, 'hedges.json'), '[]\n');
  chunks.vegetation = `vegetation.bin?v=${createHash('sha256').update(file).digest('hex').slice(0, 10)}`;
  writeFileSync(join(city, 'chunks.json'), JSON.stringify(chunks, null, 2) + '\n');
  console.log(`plants: ${rows.length} (${all.length - rows.length} guessed ones stood on floors of models), ${(file.length / 1e6).toFixed(2)} MB`);
}
