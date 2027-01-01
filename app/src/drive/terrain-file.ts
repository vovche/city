// Heights of the ground out of drive.json. A package may keep them in a file of their own: `terrain`
// then has the name of the `file` in place of the rows of `heights`. Pure, for workers too.
import type { TerrainGrid } from './terrain-grid';

/**
 * The file is gzip. Unpacked: magic, samples per side (n + 1), then the low and after them the high
 * bytes of 16-bit numbers, row by row: how far a height, in cm, is from the plane through the three
 * samples before it (left, above and between them). Samples outside the grid are 0.
 */
const MAGIC = 0x31544748; // 'HGT1'
const HEADER_BYTES = 8;

export type PackedTerrain = Omit<TerrainGrid, 'heights'> & { file: string };

const isPacked = (terrain: unknown): terrain is PackedTerrain =>
  typeof (terrain as Partial<PackedTerrain> | undefined)?.file === 'string';

/** `bytes`: the file already unpacked. */
export function readHeights(bytes: ArrayBuffer, n: number): number[][] {
  const side = n + 1;
  const count = side * side;
  const view = new DataView(bytes);
  if (
    bytes.byteLength !== HEADER_BYTES + count * 2 ||
    view.getUint32(0, true) !== MAGIC ||
    view.getUint32(4, true) !== side
  )
    throw new Error('heights: not the grid of this map');
  const low = new Uint8Array(bytes, HEADER_BYTES, count);
  const high = new Uint8Array(bytes, HEADER_BYTES + count, count);
  const rows: number[][] = [];
  let above = new Int16Array(side);
  for (let at = 0; at < count; at += side) {
    const row = new Int16Array(side);
    let left = 0;
    let corner = 0;
    for (let i = 0; i < side; i++) {
      // The store wraps the sum back to 16 bits.
      row[i] = (low[at + i]! | (high[at + i]! << 8)) + left + above[i]! - corner;
      left = row[i]!;
      corner = above[i]!;
    }
    rows.push(Array.from(row, cm => cm / 100));
    above = row;
  }
  return rows;
}

/** The parsed drive.json with its heights in place; `url` is its address. */
export async function withHeights(url: string, drive: unknown): Promise<unknown> {
  const terrain = (drive as { terrain?: unknown } | null)?.terrain;
  if (!isPacked(terrain)) return drive;
  const { file, ...grid } = terrain;
  // Like drive.json it has no version in its address, and a copy of an older map must not answer.
  const response = await fetch(url.replace(/[^/]*$/, file), { cache: 'no-cache' });
  if (!response.ok || !response.body) throw new Error(`${file}: HTTP ${response.status}`);
  const unpacked = response.body.pipeThrough(new DecompressionStream('gzip'));
  const heights = readHeights(await new Response(unpacked).arrayBuffer(), grid.n);
  return { ...(drive as object), terrain: { ...grid, heights } };
}
