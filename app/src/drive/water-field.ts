// River and pond water surfaces resolved per loaded city tile: each tile's `water` mesh
// contributes world-space triangles to a coarse spatial hash, so the walker can wade the shallow
// edge and stop where the river gets deep without a separate water dataset in the package.
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';

import {
  buildWaterTile,
  isPreparedSurface,
  isWaterSurface,
  surfaceHeightAt,
  waterTriangles,
  type PreparedSurface,
  type SurfaceGeometry,
} from './surface-arrays';
import type { WaterBed } from './water-bed';
import { createWaterCells } from './water-cells';

/** Ground this little over the water still lies under it: the drawn sheets sit a touch apart. */
const SUBMERGED_M = 0.02;

export interface WaterField {
  /** Registers the water triangles of one tile (9 floats per triangle: xyz, xyz, xyz). */
  addTile(id: string, triangles: Float32Array): void;
  /** Removes one tile's water (unloaded or swapped away). */
  removeTile(id: string): void;
  /** Highest water surface height at (x, z), or null when the point is dry. */
  surfaceAt(x: number, z: number): number | null;
  setBed?(bed: WaterBed | null): void;
  /**
   * What one stands on at (x, z): `ground`, or the bed where water covers that ground. Roads and
   * decks above the water stay as they are.
   */
  under?(x: number, z: number, ground: number): number;
  /** Number of water triangles currently registered (debug/tests). */
  triangleCount(): number;

  captureTile?(id: string): PreparedSurface | null;
  stagePreparedTile?(id: string, tile: PreparedSurface | null): () => void;
  installPreparedTile?(id: string, tile: PreparedSurface | null): void;
  clear(): void;
}

export function createWaterField(): WaterField {
  const tiles = new Map<string, PreparedSurface>();
  const cells = createWaterCells(tiles, water => water);
  let total = 0;
  let bed: WaterBed | null = null;
  const surfaceAt = (x: number, z: number): number | null => {
    const here = cells.at(x, z);
    if (!here.length) return null;
    let best: number | null = null;
    for (const tile of here) {
      const y = surfaceHeightAt(tile, x, z);
      if (y !== null && (best === null || y > best)) best = y;
    }
    return best;
  };
  function install(id: string, tile: PreparedSurface | null) {
    cells.clear();
    total -= (tiles.get(id)?.triangles.length ?? 0) / 9;
    if (tile) {
      tiles.set(id, tile);
      total += tile.triangles.length / 9;
    } else tiles.delete(id);
  }
  function stagePreparedTile(id: string, tile: PreparedSurface | null) {
    if (tile !== null && !isPreparedSurface(tile, 'water'))
      throw new TypeError('Invalid water tile');
    return () => install(id, tile);
  }
  return {
    captureTile: id => tiles.get(id) ?? null,
    stagePreparedTile,
    installPreparedTile: (id, tile) => stagePreparedTile(id, tile)(),
    addTile: (id, triangles) => install(id, buildWaterTile(triangles)),
    removeTile: id => install(id, null),
    triangleCount: () => total,
    surfaceAt,
    setBed: next => {
      bed = next;
    },
    under(x, z, ground) {
      const depth = bed?.depthAt(x, z) ?? 0;
      if (depth <= 0) return ground;
      const water = surfaceAt(x, z);
      return water === null || ground > water + SUBMERGED_M ? ground : water - depth;
    },
    clear() {
      cells.clear();
      tiles.clear();
      total = 0;
    },
  };
}

export function isWaterMesh(mesh: AbstractMesh): boolean {
  return isWaterSurface(mesh.name ?? '', mesh.material?.name ?? '');
}

function* geometry(meshes: readonly AbstractMesh[]): Generator<SurfaceGeometry> {
  for (const mesh of meshes) {
    if (!isWaterMesh(mesh)) continue;
    const positions = mesh.getVerticesData(VertexBuffer.PositionKind);
    if (!positions || positions.length < 9) continue;
    yield { positions, indices: mesh.getIndices(), world: mesh.computeWorldMatrix(true).m };
  }
}
export function waterTrianglesFromMeshes(meshes: readonly AbstractMesh[]): Float32Array {
  return waterTriangles(geometry(meshes));
}
