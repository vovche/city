// Spatial index of the rendered ground/road/track meshes for downward surface picks.
// Ground surfaces are drawn as separate meshes above the DEM (asphalt, sidewalks, paving,
// dirt tracks, yards, terrain); cars query this index instead of the DEM so their tyres
// rest on what the player actually sees. Buildings, props, trees, water and other cars are
// excluded by their material family.
import { iceAt } from '../season/ice';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import type { Material } from '@babylonjs/core/Materials/material';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { materialGroundFamily } from '../render/ground-plugin';

import {
  buildGroundTile,
  isGroundSurface,
  isPreparedSurface,
  surfaceHeightAt,
  surfaceTopAt,
  type PreparedSurface,
  type SurfaceBounds,
  type SurfaceGeometry,
} from './surface-arrays';
import type { SurfaceKind } from './surface-kind';
export { SURFACE_CELL_M, type SurfaceBounds } from './surface-arrays';

export interface SurfaceHeightSource {
  /**
   * Highest rendered ground surface at (x, z), not above `limit`, or null when no surface tile
   * covers it.
   */
  heightAt(x: number, z: number, limit?: number): number | null;
  /** What the highest of them is made of; absent where nothing knows. */
  kindAt?(x: number, z: number): SurfaceKind | null;
}

export interface SurfaceIndex extends SurfaceHeightSource {
  /** Indexes a tile's rendered ground meshes; returns the XZ bounds that changed, if any. */
  addTile(id: string, meshes: readonly AbstractMesh[]): SurfaceBounds | null;
  /** Extracts without changing any active ground probe. The returned installer does no mesh I/O. */
  stageTile(id: string, meshes: readonly AbstractMesh[]): () => SurfaceBounds | null;
  /** Drops a tile's surfaces; returns its former bounds for cache invalidation. */
  removeTile(id: string): SurfaceBounds | null;

  captureTile?(id: string): PreparedSurface | null;
  stagePreparedTile?(id: string, tile: PreparedSurface | null): () => SurfaceBounds | null;
  installPreparedTile?(id: string, tile: PreparedSurface | null): SurfaceBounds | null;
  /** Ground that no tile draws (a site's own terrain); it wins where it is higher. */
  setOverlay(ground: ((x: number, z: number) => number | null) | null): void;
  /** Lowers the drawn ground to the bed where water covers it (`WaterField.under`). */
  setUnder?(under: ((x: number, z: number, ground: number) => number) | null): void;
  clear(): void;
}

function* geometry(meshes: readonly AbstractMesh[]): Generator<SurfaceGeometry> {
  for (const mesh of meshes) {
    const material = mesh.material as Material | null;
    if (
      !material ||
      (materialGroundFamily(material) === 'none' && !isGroundSurface(material.name ?? ''))
    )
      continue;
    const positions = mesh.getVerticesData(VertexBuffer.PositionKind);
    if (!positions || positions.length < 9) continue;
    const indices = mesh.getIndices();
    if (!indices || indices.length < 3) continue;
    mesh.computeWorldMatrix(true);
    yield { positions, indices, world: mesh.getWorldMatrix().m, material: material.name ?? '' };
  }
}

// All the wheel, foot and light probes in a neighbourhood usually see the same
// few tiles. Cache their identities only. Every probe still tests the exact triangles.
const PROBE_CELL_M = 128;
const CACHE_SLOTS = 256;
/** Offset neighbouring columns so probes along a row or column spread across the cache. */
const COLUMN_STRIDE = 17;

export function createSurfaceIndex(): SurfaceIndex {
  const tiles = new Map<string, PreparedSurface>();
  const cells: { x: number; z: number; tiles: PreparedSurface[] }[] = [];
  function candidates(x: number, z: number) {
    const ix = Math.floor(x / PROBE_CELL_M),
      iz = Math.floor(z / PROBE_CELL_M);
    const slot = (ix * COLUMN_STRIDE + iz) & (CACHE_SLOTS - 1);
    const cached = cells[slot];
    if (cached && cached.x === ix && cached.z === iz) return cached.tiles;
    const left = ix * PROBE_CELL_M,
      top = iz * PROBE_CELL_M;
    const here = cached?.tiles ?? [];
    here.length = 0;
    for (const tile of tiles.values()) {
      const b = tile.bounds;
      if (
        b.maxX < left ||
        b.maxZ < top ||
        b.minX > left + PROBE_CELL_M ||
        b.minZ > top + PROBE_CELL_M
      )
        continue;
      here.push(tile);
    }
    cells[slot] = { x: ix, z: iz, tiles: here };
    return here;
  }
  let overlay: ((x: number, z: number) => number | null) | null = null;
  let under: ((x: number, z: number, ground: number) => number) | null = null;
  function install(id: string, tile: PreparedSurface | null) {
    cells.length = 0;
    if (tile) tiles.set(id, tile);
    else tiles.delete(id);
    return tile ? { ...tile.bounds } : null;
  }
  const stageTile: SurfaceIndex['stageTile'] = (id, meshes) => {
    const tile = buildGroundTile(geometry(meshes));
    return () => install(id, tile);
  };
  function stagePreparedTile(id: string, tile: PreparedSurface | null) {
    if (tile !== null && !isPreparedSurface(tile, 'ground'))
      throw new TypeError('Invalid ground tile');
    return () => install(id, tile);
  }
  return {
    stageTile,
    captureTile: id => tiles.get(id) ?? null,
    stagePreparedTile,
    installPreparedTile: (id, tile) => stagePreparedTile(id, tile)(),
    addTile: (id, meshes) => stageTile(id, meshes)(),
    removeTile(id) {
      const old = tiles.get(id);
      if (tiles.delete(id)) cells.length = 0;
      return old ? { ...old.bounds } : null;
    },
    heightAt(x, z, limit) {
      let best: number | null = overlay?.(x, z) ?? null;
      for (const tile of candidates(x, z)) {
        const y = surfaceHeightAt(tile, x, z, undefined, limit);
        if (y !== null && (best === null || y > best)) best = y;
      }
      const ground = best === null || !under ? best : under(x, z, best);
      const ice = iceAt(x, z);
      return ice !== null && (ground === null || ice > ground) ? ice : ground;
    },
    kindAt(x, z) {
      let best: { y: number; kind: SurfaceKind } | null = null;
      for (const tile of candidates(x, z)) {
        const top = surfaceTopAt(tile, x, z);
        if (top && (!best || top.y > best.y)) best = top;
      }
      return best?.kind ?? null;
    },
    setOverlay(ground) {
      overlay = ground;
    },
    setUnder(next) {
      under = next;
    },
    clear() {
      cells.length = 0;
      tiles.clear();
    },
  };
}
