// Moves the heights of the ground out of drive.json into `heights.bin`; app/src/drive/terrain-file.ts describes the file.
// The tools that read the heights of a built map (`build.py --ground`) take the drive.json this script keeps with --keep.
//
//   bun kamianets/pack_heights.mjs <package> --keep <file>
import { createHash } from 'node:crypto';
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { readHeights } from '../../../../app/src/drive/terrain-file.ts';

const MAGIC = 0x31544748;
const HEAD_BYTES = 8;

/** The file before gzip. */
export function packHeights(rows) {
  const side = rows.length;
  const count = side * side;
  const file = new Uint8Array(HEAD_BYTES + count * 2);
  const view = new DataView(file.buffer);
  view.setUint32(0, MAGIC, true);
  view.setUint32(4, side, true);
  const cm = rows.map(row => row.map(h => Math.round(h * 100)));
  const at = (j, i) => cm[j]?.[i] ?? 0;
  for (let j = 0; j < side; j++)
    for (let i = 0; i < side; i++) {
      const step = at(j, i) - at(j, i - 1) - at(j - 1, i) + at(j - 1, i - 1);
      file[HEAD_BYTES + j * side + i] = step;
      file[HEAD_BYTES + count + j * side + i] = step >> 8;
    }
  const back = readHeights(file.buffer, side - 1);
  if (!rows.every((row, j) => row.length === side && row.every((h, i) => h === back[j][i])))
    throw new Error('heights that whole centimetres in 16 bits cannot hold');
  return file;
}

if (import.meta.main) {
  const [city, flag, keep] = process.argv.slice(2);
  if (!city || flag !== '--keep' || !keep) throw new Error('usage: pack_heights.mjs <package> --keep <file>');
  const path = join(city, 'drive.json');
  const drive = JSON.parse(readFileSync(path, 'utf8'));
  if (drive.terrain.file) {
    console.log('heights: already packed');
  } else {
    copyFileSync(path, keep);
    const { heights, ...grid } = drive.terrain;
    const file = gzipSync(packHeights(heights), { level: 9 });
    const mark = createHash('sha256').update(file).digest('hex').slice(0, 10);
    writeFileSync(join(city, 'heights.bin'), file);
    writeFileSync(path, JSON.stringify({ ...drive, terrain: { ...grid, file: `heights.bin?v=${mark}` } }));
    console.log(`heights: ${(file.length / 1e6).toFixed(2)} MB`);
  }
}
