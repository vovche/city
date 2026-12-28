// The bed under rivers, lakes and ponds: a sparse grid of depths below the drawn water, built by
// map/generator/water_bed.py (`water-bed.bin` in the map package). The format is described there.

const MAGIC = 0x31444542; // 'BED1'
const HEADER_BYTES = 14;
const STEP_M = 0.05;

export interface WaterBed {
  /** Water over the bed at (x, z), m, between the four nearest cells; 0 where the grid is silent. */
  depthAt(x: number, z: number): number;
}

/** `bytes`: the file already unpacked. Throws on a file that is not a bed grid. */
export function parseWaterBed(bytes: ArrayBuffer): WaterBed {
  const view = new DataView(bytes);
  if (view.getUint32(0, true) !== MAGIC) throw new Error('Not a water bed');
  const cell = view.getFloat32(4, true);
  const side = view.getUint16(8, true);
  const count = view.getUint32(10, true);
  const tiles = new Map<number, Uint8Array>();
  const key = (tx: number, tz: number): number => tx * 65536 + tz;
  let at = HEADER_BYTES;
  for (let n = 0; n < count; n++) {
    const tile = new Uint8Array(bytes, at + 4, side * side);
    // Each byte is the step from the cell before it in its row.
    // Keep the sum in a number. The byte store wraps it back to the depth at this cell.
    for (let row = 0; row < tile.length; row += side) {
      let depth = tile[row]!;
      for (let i = row + 1; i < row + side; i++) {
        depth += tile[i]!;
        tile[i] = depth;
      }
    }
    tiles.set(key(view.getInt16(at, true), view.getInt16(at + 2, true)), tile);
    at += 4 + tile.length;
  }
  const value = (i: number, k: number): number => {
    const tx = Math.floor(i / side);
    const tz = Math.floor(k / side);
    return tiles.get(key(tx, tz))?.[(k - tz * side) * side + (i - tx * side)] ?? 0;
  };
  return {
    depthAt(x, z) {
      const u = x / cell - 0.5;
      const v = z / cell - 0.5;
      const i = Math.floor(u);
      const k = Math.floor(v);
      const fx = u - i;
      const fz = v - k;
      const near = value(i, k) * (1 - fx) + value(i + 1, k) * fx;
      const far = value(i, k + 1) * (1 - fx) + value(i + 1, k + 1) * fx;
      return (near * (1 - fz) + far * fz) * STEP_M;
    },
  };
}

/** Null when the map has no bed grid (an older package): water keeps the drawn ground for a bed. */
export async function loadWaterBed(url: string): Promise<WaterBed | null> {
  try {
    const response = await fetch(url);
    if (!response.ok || !response.body) return null;
    const unpacked = response.body.pipeThrough(new DecompressionStream('gzip'));
    return parseWaterBed(await new Response(unpacked).arrayBuffer());
  } catch (error) {
    console.warn('water bed', error);
    return null;
  }
}
