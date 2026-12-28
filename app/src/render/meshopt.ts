import { MeshoptCompression } from '@babylonjs/core/Meshes/Compression/meshoptCompression';
import { MeshoptDecoder } from 'meshoptimizer/decoder';

/** Babylon asks for a worker even in a browser without one. Leaving the pool empty
 * lets meshoptimizer decode the same buffers locally. Keep its shared module untouched. */
export function meshoptForBabylon(): typeof MeshoptDecoder {
  return typeof Worker === 'function' ? MeshoptDecoder : { ...MeshoptDecoder, useWorkers() {} };
}

/**
 * Babylon's EXT_meshopt_compression support expects a global `MeshoptDecoder` loaded from a script
 * URL (a CDN by default). Provide the bundled decoder (wasm inlined in the package) as that global
 * and point the loader at an empty data: script so nothing is fetched. Uncompressed GLBs never
 * touch the decoder.
 */
(globalThis as { MeshoptDecoder?: unknown }).MeshoptDecoder = meshoptForBabylon();
MeshoptCompression.Configuration = { decoder: { url: 'data:text/javascript;charset=utf-8,' } };
