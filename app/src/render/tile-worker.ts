/// <reference lib="webworker" />
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { HttpError, resolveCachedBlob } from '../app/world-cache';
import type { PreparedBatch } from './tile-batches';
import { planTileBatches, preparedBatchBuffers } from './tile-batches';
import { isBinaryTile, readBinaryTile } from './tile-binary';
import { decodeMeshoptGlb } from './tile-decode';
import { repairTileBuffer } from './tile-repair-buffer';
import { planTileSurfaces, tileSurfaceBuffers, type PreparedTileSurfaces } from './tile-surfaces';

export type TileWorkerRequest =
  | { id: number; glb: ArrayBuffer; binary?: boolean }
  | { id: number; url: string; bytes?: number | null; binary?: boolean };

export interface PreparedTile {
  batches: PreparedBatch[];
  surfaces?: PreparedTileSurfaces;
}

export type TileWorkerReply =
  | { id: number; glb: ArrayBuffer; prepared?: PreparedTile }
  | { id: number; error: string }
  | { id: number; error: string; status: number; url: string };

async function decode(request: TileWorkerRequest): Promise<ArrayBuffer> {
  if ('glb' in request) return decodeMeshoptGlb(request.glb, MeshoptDecoder, request.binary);

  const { url, bytes } = request;
  const blob = await resolveCachedBlob(url, undefined, bytes);
  const response = blob ?? (await fetch(url));
  if ('ok' in response && !response.ok) throw new HttpError(response.status, url);
  const glb = await response.arrayBuffer();
  // A packet at a GLB URL must not pass through the decoder as a successful conversion.
  if (request.binary && isBinaryTile(glb)) throw Error('Expected a GLB at ' + url);
  const binary = request.binary === true && (bytes == null || bytes === glb.byteLength);
  // The transform reads its input without transferring it, so glTF can still use the original.
  return decodeMeshoptGlb(glb, MeshoptDecoder, binary).catch(() => glb);
}

self.onmessage = async (event: MessageEvent<TileWorkerRequest>) => {
  const { id } = event.data;
  try {
    const glb = repairTileBuffer(await decode(event.data));
    if ('url' in event.data && event.data.binary === true && isBinaryTile(glb)) {
      try {
        const parts = readBinaryTile(glb);
        const batches = planTileBatches(parts);
        const prepared: PreparedTile = { batches };
        let surfaceBuffers: ArrayBuffer[] = [];
        try {
          const surfaces = planTileSurfaces(parts, batches);
          surfaceBuffers = tileSurfaceBuffers(surfaces);
          prepared.surfaces = surfaces;
        } catch {
          // Keep valid batches and let live meshes supply both surface layers.
        }
        if (batches.length || prepared.surfaces) {
          const reply: TileWorkerReply = { id, glb, prepared };
          const transfer = [...new Set([glb, ...preparedBatchBuffers(batches), ...surfaceBuffers])];
          postMessage(reply, transfer);
          return;
        }
      } catch {
        // Preparation is optional. The original packet remains usable on its own.
      }
    }
    const reply: TileWorkerReply = { id, glb };
    postMessage(reply, [glb]);
  } catch (error) {
    const reply: TileWorkerReply =
      error instanceof HttpError
        ? { id, error: error.message, status: error.status, url: error.url }
        : { id, error: error instanceof Error ? error.message : String(error) };
    postMessage(reply);
  }
};
