// Unpacks the full bodies (crowd-near.bin) while the game runs, one short step per frame: vertices,
// triangles, then the geometry texture in strips.
import type { CrowdData, CrowdDecoder } from './crowd-data';
import { decodeIndices, decodeVertices } from './crowd-data';
import { VERTEX_WORDS } from './crowd-format';
import { GEOMETRY_TEXTURE_WIDTH } from './crowd-material';

/** Rows of the geometry texture sent in one frame; a row is 16 KB. */
export const UPLOAD_ROWS = 16;

/**
 * Returns the function to call once per frame until it returns true. Only then is
 * `data.nearReady` set, so nobody is drawn from vertices the GPU has not got.
 */
export function createNearSteps(
  data: CrowdData,
  file: Uint8Array,
  decoder: CrowdDecoder,
  uploadGeometry: (fromRow: number, toRow: number) => void,
): () => boolean {
  const { base, near } = data.manifest;
  const endRow = Math.ceil((base.vertices + near.vertices) / GEOMETRY_TEXTURE_WIDTH);
  let row = Math.floor(base.vertices / GEOMETRY_TEXTURE_WIDTH);
  let decoded = 0;
  return () => {
    if (decoded === 0) {
      const target = data.vertices.subarray(base.vertices * VERTEX_WORDS);
      decodeVertices(decoder, file, 0, near, target);
      decoded = 1;
    } else if (decoded === 1) {
      decodeIndices(decoder, file, near.vertexBytes, near, data.indices.subarray(base.indices));
      decoded = 2;
    } else {
      const to = Math.min(endRow, row + UPLOAD_ROWS);
      uploadGeometry(row, to);
      row = to;
      data.nearReady = row >= endRow;
    }
    return data.nearReady;
  };
}
