import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { Material } from '@babylonjs/core/Materials/material';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { Scene } from '@babylonjs/core/scene';
import { HttpError, fetchCached, resolveCachedAsset, resolveCachedBlob } from '../app/world-cache';
import { partialCityImport } from './partial-city-import';
import { atlasUrlResolver, sharedAtlas, shareAtlasTextures } from './shared-textures';
import { type TileDecoder, defaultTileDecoder } from './tile-client';
import { isBinaryTile, MAX_PACKET_BYTES } from './tile-binary';
import type { PreparedTile } from './tile-worker';
import { isCompleteGlb } from './tile-decode';
import type { ImportedChunk, LoadWorldDeps } from './world';

/**
 * The OSM world stacks flat overlays (asphalt, sidewalks, markings) a few centimetres apart. At
 * kilometres of draw distance that is below depth-buffer precision, so order them by class.
 */
const OVERLAY_DEPTH: Record<string, number> = {
  water: -1,
  sidewalk: -1,
  path: -2,
  road_service: -3,
  road_minor: -4,
  road_major: -5,
  road_marking: -6,
};

/** The worker owns the transferred bytes. A failed transfer must leave a usable GLB fallback. */
async function modelSource(
  url: string,
  bytes: number | null | undefined,
  onProgress: (fraction: number) => void,
  decode: TileDecoder | null,
  binary: boolean,
  workerSource: boolean,
  scene?: Scene,
): Promise<{
  source: string | Uint8Array<ArrayBuffer>;
  original?: Blob | null;
  workerPacket?: boolean;
  dispose?: () => void;
}> {
  // Cache Storage treats callback exceptions as cache failures. Preserve the
  // original error and stop before decoding or trying the bare URL.
  let progressFailure: { error: unknown } | undefined;
  const report = (value: number) => {
    if (progressFailure) return;
    try {
      onProgress(value);
    } catch (error) {
      progressFailure = { error };
    }
  };
  if (!decode) {
    const asset = await resolveCachedAsset(url, report, bytes);
    if (progressFailure) {
      asset.dispose?.();
      throw progressFailure.error;
    }
    return { source: asset.url, dispose: asset.dispose };
  }
  if (workerSource && decode.loadSource) {
    let glb: ArrayBuffer | undefined;
    try {
      glb = binary
        ? await decode.loadSource(url, bytes, true)
        : await decode.loadSource(url, bytes);
    } catch (error) {
      if (scene?.isDisposed || error instanceof HttpError) throw error;
      // A worker or transport failure can still use the ordinary page cache and decoder.
    }
    if (glb) {
      onProgress(1);
      return { source: new Uint8Array(glb), workerPacket: binary };
    }
  }
  // A URL failure must never trigger another conversion on the page.
  if (workerSource) binary = false;
  const cached = await resolveCachedBlob(url, report, bytes);
  if (progressFailure) throw progressFailure.error;
  if (scene?.isDisposed) throw Error('Scene disposed during tile load');
  let blob = cached;
  if (!blob) {
    const response = await fetch(url);
    if (!response.ok) throw new HttpError(response.status, url);
    blob = await response.blob();
    onProgress(1);
  }
  const buffer = await blob.arrayBuffer();
  try {
    return { source: new Uint8Array(await decode(buffer, binary)), original: cached };
  } catch (err) {
    if (err instanceof HttpError) throw err;
    return { source: new Uint8Array(await blob.arrayBuffer()) };
  }
}

function applyOverlayDepth(materials: Material[], url: string): void {
  if (!url.includes('/okhtyrka/')) return;
  for (const material of materials) {
    const offset = OVERLAY_DEPTH[material.name];
    if (offset === undefined) continue;
    material.zOffset = offset;
    material.zOffsetUnits = offset * 4;
  }
}

/** Parentless transform nodes an import added to the scene (loader root nodes not in its result). */
function newRootsOf(scene: Scene, before: ReadonlySet<TransformNode>): TransformNode[] {
  return scene.transformNodes.filter(node => !before.has(node) && !node.parent);
}

const STATIC_CITY_TILE = /^\/okhtyrka\/(?:okhtyrka|region)-\d+_\d+(?:-far)?\.glb(?:\?[^#]*)?$/;

/** Read a versioned packet if the package actually advertises one. A GLB is always available. */
async function sibling(url: string, bytes: number): Promise<ArrayBuffer> {
  if (!Number.isSafeInteger(bytes) || bytes <= 0 || bytes > MAX_PACKET_BYTES)
    throw Error('Invalid BCT1 size');
  const res = await fetchCached(url.replace(/\.glb(?=\?|$)/, '.bct'));
  if (!res.ok) throw new HttpError(res.status, url);
  const buffer = await res.arrayBuffer();
  if (buffer.byteLength !== bytes) throw Error('BCT1 size mismatch');
  return buffer;
}

async function direct(
  scene: Scene,
  url: string,
  data: ArrayBuffer,
  prepared?: PreparedTile,
): Promise<ImportedChunk> {
  const { importBinaryTile } = await import('./tile-render');
  const chunk: ImportedChunk = await importBinaryTile(scene, data, {
    url,
    ...(prepared ? { preparedBatches: prepared.batches } : {}),
    resolve: atlasUrlResolver(url),
    shared: (uri, u, v, mask) => sharedAtlas(scene, uri, u, v, mask),
    finalize(materials) {
      applyOverlayDepth(materials, url);
      shareAtlasTextures(scene, materials);
    },
  });
  if (prepared?.surfaces) chunk.preparedSurfaces = prepared.surfaces;
  return chunk;
}

/** A concurrent hero load must not become part of this tile's freeze and disposal lists. */
function newMaterials(meshes: ImportedChunk['meshes'], before: Set<Material>): Material[] {
  const added = new Set<Material>();
  const record = (m: Material | null) => {
    if (!m || before.has(m) || added.has(m)) return;
    added.add(m);
    const sub = (m as Material & { subMaterials?: (Material | null)[] }).subMaterials;
    if (sub) for (const entry of sub) record(entry);
  };
  for (const mesh of meshes) record(mesh.material);
  return [...added];
}

export async function importChunk(
  scene: Scene,
  url: string,
  bytes: number | null | undefined,
  onProgress: (fraction: number) => void,
  deps: LoadWorldDeps,
  bctBytes?: number,
  atlasMode: 'eager' | 'staged' = 'eager',
): Promise<ImportedChunk> {
  if (scene.isDisposed) throw Error('Scene disposed before tile load');
  const cityTile = STATIC_CITY_TILE.test(url);
  const staticCityGlb =
    cityTile || STATIC_CITY_TILE.test(url.replace(/^\/__bell-dev\/bake\/[^/?#]+/, ''));
  const stagedCity = atlasMode === 'staged' && cityTile;
  const pageBinary = deps.binaryTiles === true && scene.useRightHandedSystem && cityTile;
  const workerBinary = deps.workerBinaryTiles === true && stagedCity && scene.useRightHandedSystem;
  const binary = pageBinary || workerBinary;
  const hasSibling = binary && bctBytes !== undefined;
  if (hasSibling) {
    let packet: ArrayBuffer | undefined;
    try {
      packet = await sibling(url, bctBytes);
    } catch (error) {
      if (scene.isDisposed) throw error;
      // Missing optional sidecars fall through to the ordinary GLB.
    }
    if (packet) {
      onProgress(1);
      try {
        return await direct(scene, url, packet);
      } catch (error) {
        if (scene.isDisposed) throw error;
        // A damaged sidecar must not trigger another binary conversion.
      }
    }
  }
  const decode = deps.decodeTile === undefined ? defaultTileDecoder() : deps.decodeTile;
  const workerSource = stagedCity && !pageBinary && !hasSibling;
  const convert = !hasSibling && (pageBinary || (workerBinary && !!decode?.loadSource));
  const asset = await modelSource(url, bytes, onProgress, decode, convert, workerSource, scene);

  if (scene.isDisposed) {
    asset.dispose?.();
    throw Error('Scene disposed during tile load');
  }
  let input = asset.source;
  if ((pageBinary || asset.workerPacket) && input instanceof Uint8Array) {
    const packet = isBinaryTile(input.buffer);
    const returnedGlb = isCompleteGlb(input.buffer);
    if (packet) {
      try {
        const prepared =
          workerBinary && asset.workerPacket ? decode?.takePrepared?.(input.buffer) : undefined;
        if (prepared) {
          return await direct(scene, url, input.buffer, prepared);
        }
        return await direct(scene, url, input.buffer);
      } catch (error) {
        if (scene.isDisposed) throw error;
      }
    }
    if (asset.workerPacket && !returnedGlb) {
      // Includes truncated replies shorter than a BCT1 header. The original
      // belongs to the worker, so reacquire it once without another URL job.
      input = (await modelSource(url, bytes, () => {}, decode, false, false, scene)).source;
      if (scene.isDisposed) throw Error('Scene disposed during tile recovery');
    } else if (packet) {
      input = asset.original ? new Uint8Array(await asset.original.arrayBuffer()) : url;
    }
  }
  const before = new Set(scene.materials);
  const beforeNodes = new Set(scene.transformNodes);
  // Match Babylon's completion pass while the loader still suppresses material dirtiness.
  function initializeTileLights(material: Material): void {
    if (!(material instanceof PBRMaterial) || before.has(material)) return;
    material.maxSimultaneousLights = Math.max(material.maxSimultaneousLights, scene.lights.length);
  }

  const partial =
    staticCityGlb || atlasMode === 'staged' ? partialCityImport(scene, before) : undefined;
  let result;
  try {
    result = await (deps.importMeshes ?? ImportMeshAsync)(input, scene, {
      pluginExtension: '.glb',
      pluginOptions: {
        gltf: {
          // Textures must stay raw sRGB: three r128 did no colour management (R7a).
          useSRGBBuffers: false,
          preprocessUrlAsync: atlasUrlResolver(url),
          onMeshLoaded: partial?.onMeshLoaded,
          onTextureLoaded: partial?.onTextureLoaded,
          onMaterialLoaded: partial
            ? material => {
                partial.onMaterialLoaded(material);
                if (staticCityGlb) initializeTileLights(material);
              }
            : undefined,
        },
      },
      onProgress: e => {
        if (e.lengthComputable && e.total > 0) onProgress(Math.min(1, e.loaded / e.total));
      },
    });
  } catch (error) {
    partial?.discard();
    throw error;
  } finally {
    asset.dispose?.();
  }
  const materials = newMaterials(result.meshes, before);
  const finalizeAtlas = () => {
    applyOverlayDepth(materials, url);
    shareAtlasTextures(scene, materials);
  };
  const deferAtlas = atlasMode === 'staged' && staticCityGlb;
  if (!deferAtlas) finalizeAtlas();
  const nodes = [...result.meshes, ...(result.transformNodes ?? [])];
  const roots = nodes.filter(node => !node.parent) as TransformNode[];
  return {
    ...(deferAtlas ? { finalizeAtlas } : {}),
    meshes: result.meshes,
    materials,
    roots: roots.length ? roots : newRootsOf(scene, beforeNodes),
  };
}
