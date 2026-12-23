import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Material } from '@babylonjs/core/Materials/material';
import type { BatchableWorld } from './outdoor-batches';
import type { PreparedTileSurfaces } from './tile-surfaces';
import { runBudgeted, type TileBudget } from './tile-budget';
import type { ImportedChunk } from './world';

export interface CityTileContext {
  readonly id: string;
  /** Read the arrays again after batching, which replaces them. */
  readonly tile: BatchableWorld;
  readonly intended: Map<AbstractMesh, boolean>;
  readonly budget: TileBudget;
  readonly preparedSurfaces?: PreparedTileSurfaces;
  /** Record intermediate materials before another pass can replace or dispose their users. */
  remember(material: Material): void;
}
export interface CityTileOptions {
  budget: TileBudget;
  signal?: AbortSignal;
  isCurrent(): boolean;
  removeOld?(meshes: AbstractMesh[]): void;
  /** Restore app indices after world ownership is restored, before replacement disposal. */
  rollback?(old: AbstractMesh[] | undefined, replacement: AbstractMesh[]): void;
  /** The synchronous installer sees provisional owners. Old resources remain alive. */
  prepare(context: CityTileContext): Promise<() => void>;
}

export function stageTile(id: string, imported: ImportedChunk, budget: TileBudget) {
  const intended = new Map<AbstractMesh, boolean>();
  const candidates = new Set(imported.materials);
  for (const mesh of imported.meshes) {
    intended.set(mesh, mesh.isVisible);
    mesh.isVisible = false;
    if (mesh.material) candidates.add(mesh.material);
  }
  const tile: BatchableWorld = {
    staticMeshes: [],
    outdoorMeshes: [],
    outdoorRevision: 0,
  };
  const context: CityTileContext = {
    id,
    tile,
    intended,
    budget,
    ...(imported.preparedSurfaces && { preparedSurfaces: imported.preparedSurfaces }),
    remember(material) {
      candidates.add(material);
    },
  };
  return {
    tile,
    candidates,
    async prepare(
      freezeOne: (mesh: AbstractMesh) => void,
      options: CityTileOptions,
      current: () => boolean,
    ) {
      await runBudgeted(tile.staticMeshes, freezeOne, budget);
      if (!current()) return;
      const publish = await options.prepare(context);
      const wait = budget.checkpoint();
      if (wait) await wait;
      return publish;
    },
    reveal() {
      for (const mesh of tile.staticMeshes) mesh.isVisible = intended.get(mesh) === true;
    },
    discard() {
      const meshes = new Set([...imported.meshes, ...tile.staticMeshes, ...intended.keys()]);
      for (const mesh of meshes) if (mesh.material) candidates.add(mesh.material);
      for (const node of [...meshes, ...imported.roots])
        if (!node.isDisposed()) node.dispose(false, false);
    },
  };
}
