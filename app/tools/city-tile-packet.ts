// Optional offline adapter for one existing GLB. It never mutates a world or writes a manifest.
// Pipe stdout to a staging file; unsupported GLBs exit without emitting a partial packet.
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { decodeMeshoptGlb, GLB_MAGIC } from '../src/render/tile-decode';
import { isBinaryTile, readBinaryTile } from '../src/render/tile-binary';

export class UnsupportedCityTileError extends Error {}

export async function cityTilePacket(input: ArrayBuffer): Promise<ArrayBuffer> {
  if (input.byteLength < 12 || new DataView(input).getUint32(0, true) !== GLB_MAGIC)
    throw Error('Expected a GLB input');
  const result = await decodeMeshoptGlb(input, MeshoptDecoder, true);
  if (!isBinaryTile(result))
    throw new UnsupportedCityTileError('Unsupported static tile. Keep the existing GLB.');
  readBinaryTile(result);
  return result;
}

if (import.meta.main) {
  const filename = process.argv[2];
  if (
    process.argv.length !== 3 ||
    !filename ||
    !filename.toLowerCase().endsWith('.glb') ||
    process.stdout.isTTY
  ) {
    console.error('Usage: bun tools/city-tile-packet.ts TILE.glb > STAGING/TILE.bct');
    process.exit(2);
  }
  const packet = await cityTilePacket(await Bun.file(filename).arrayBuffer());
  await Bun.write(Bun.stdout, packet);
  console.error(JSON.stringify({ bctBytes: packet.byteLength }));
}
