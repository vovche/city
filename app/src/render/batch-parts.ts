// What went into a merged mesh: merging loses which triangles were a bench and which a lamp.
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';

/** Sources follow each other in the index buffer in this order. */
export interface BatchPart {
  material: string;
  /** Length of its run in the index buffer. */
  indices: number;
}

const known = new WeakMap<AbstractMesh, readonly BatchPart[]>();

export function rememberBatchParts(mesh: AbstractMesh, parts: readonly BatchPart[]): void {
  known.set(mesh, parts);
}

/** undefined: the mesh was not merged. */
export const batchParts = (mesh: AbstractMesh): readonly BatchPart[] | undefined => known.get(mesh);
