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
  /** Highest rendered ground surface at (x, z), or null when no surface tile covers it. */
  heightAt(x: number, z: number): number | null;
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

export function createSurfaceIndex(): SurfaceIndex {
  const tiles = new Map<string, PreparedSurface>();
  let overlay: ((x: number, z: number) => number | null) | null = null;
  let under: ((x: number, z: number, ground: number) => number) | null = null;
  function install(id: string, tile: PreparedSurface | null) {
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
      tiles.delete(id);
      return old ? { ...old.bounds } : null;
    },
    heightAt(x, z) {
      let best: number | null = overlay?.(x, z) ?? null;
      for (const tile of tiles.values()) {
        const y = surfaceHeightAt(tile, x, z);
        if (y !== null && (best === null || y > best)) best = y;
      }
      const ground = best === null || !under ? best : under(x, z, best);
      const ice = iceAt(x, z);
      return ice !== null && (ground === null || ice > ground) ? ice : ground;
    },
    kindAt(x, z) {
      let best: { y: number; kind: SurfaceKind } | null = null;
      for (const tile of tiles.values()) {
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
    clear: () => tiles.clear(),
  };
}
