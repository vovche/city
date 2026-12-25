// Reads the packed crowd files (tools/people/crowd/bake.ts). Pure: takes a decoder, touches no GPU.
import {
  CROWD_FILE_VERSION,
  RIG_FLOATS,
  VERTEX_BYTES,
  VERTEX_WORDS,
  type CrowdFileSizes,
  type CrowdManifest,
} from './crowd-format';

/** The subset of the meshoptimizer decoder used here. */
export interface CrowdDecoder {
  ready: Promise<void>;
  decodeVertexBuffer(target: Uint8Array, count: number, size: number, source: Uint8Array): void;
  decodeIndexBuffer(target: Uint8Array, count: number, size: number, source: Uint8Array): void;
}

export interface CrowdData {
  manifest: CrowdManifest;
  /** Vertices of both files; the near part is filled by `createNearSteps`. */
  vertices: Uint32Array;
  indices: Uint32Array;
  /** Rest bones of every shape, RIG_FLOATS each. */
  rigs: Float32Array;
  /** The level 0 bodies are decoded and on the GPU. */
  nearReady: boolean;
}

/** Starts on the next multiple of four, which the typed arrays need. */
const aligned = (file: Uint8Array, from: number, length: number): Uint8Array =>
  file.slice(from, from + length);

/** Decodes the vertices packed at `offset` of the file to the start of `target`. */
export function decodeVertices(
  decoder: CrowdDecoder,
  file: Uint8Array,
  offset: number,
  { vertices, vertexBytes }: CrowdFileSizes,
  target: Uint32Array,
): void {
  const bytes = new Uint8Array(target.buffer, target.byteOffset, vertices * VERTEX_BYTES);
  const packed = file.subarray(offset, offset + vertexBytes);
  decoder.decodeVertexBuffer(bytes, vertices, VERTEX_BYTES, packed);
}

/** Decodes the triangles packed at `offset` of the file to the start of `target`. */
export function decodeIndices(
  decoder: CrowdDecoder,
  file: Uint8Array,
  offset: number,
  { indices, indexBytes }: CrowdFileSizes,
  target: Uint32Array,
): void {
  const bytes = new Uint8Array(target.buffer, target.byteOffset, indices * 4);
  decoder.decodeIndexBuffer(bytes, indices, 4, file.subarray(offset, offset + indexBytes));
}

export async function parseCrowd(file: Uint8Array, decoder: CrowdDecoder): Promise<CrowdData> {
  await decoder.ready;
  const jsonLength = new DataView(file.buffer, file.byteOffset).getUint32(0, true);
  const manifest = JSON.parse(
    new TextDecoder().decode(file.subarray(4, 4 + jsonLength)),
  ) as CrowdManifest;
  if (manifest.version !== CROWD_FILE_VERSION)
    throw new Error(`crowd.bin version ${manifest.version}, expected ${CROWD_FILE_VERSION}`);
  const { base, near, shapes } = manifest;
  const rigBytes = shapes.length * RIG_FLOATS * 4;
  const rigs = new Float32Array(aligned(file, 4 + jsonLength, rigBytes).buffer);
  const data = {
    manifest,
    vertices: new Uint32Array((base.vertices + near.vertices) * VERTEX_WORDS),
    indices: new Uint32Array(base.indices + near.indices),
    rigs,
    nearReady: false,
  };
  const start = 4 + jsonLength + rigBytes;
  decodeVertices(decoder, file, start, base, data.vertices);
  decodeIndices(decoder, file, start + base.vertexBytes, base, data.indices);
  return data;
}

/** Bones of one shape in rest, metres; see `RIG_BONE_FLOATS`. */
export const rigOf = ({ rigs }: CrowdData, shape: number): Float32Array =>
  rigs.subarray(shape * RIG_FLOATS, (shape + 1) * RIG_FLOATS);
