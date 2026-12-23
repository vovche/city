/** Streamed city tiles as detail sources: change tracking and world-space triangle indexing. */
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Matrix } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Node } from '@babylonjs/core/node';
import { classifyMesh, type MeshLayerId } from '../layer-families';
import type { LoadedWorld } from '../world';
import { indexTriangles, relevant, type TileIndex } from './detail-field';
import { surfaceName } from './surface-plugin';

/** World meshes outside every tile (the authored shell). */
const SHELL = '';
/** Work done between yields, to hold the frame budget. */
const VERTICES_PER_SLICE = 2000;
const INDICES_PER_SLICE = 1500;

export interface Tile {
  meshes: readonly AbstractMesh[];
  near: boolean;
  hash: number;
  /** minX, minZ, maxX, maxZ */
  bounds: [number, number, number, number];
  index?: TileIndex;
  /** Patches this tile has ever contributed to, kept when the index is evicted. */
  keys: Set<number>;
}

function semantic(mesh: AbstractMesh): { material: string; layer: MeshLayerId } | null {
  const material = mesh.material;
  if (!material) return null;
  const metadata = mesh.metadata as { cityLayer?: string } | null;
  const verdict = classifyMesh({
    name: mesh.name,
    materials: [material.name],
    ancestors: [],
    stampedLayer: metadata?.cityLayer,
  });
  const batch = /^(?:tree_canopy\/)?outdoor-batch\/(?:\[ground:[a-z-]+\]\/)?([^/]+)\//;
  const name =
    surfaceName(material as StandardMaterial) ?? batch.exec(material.name)?.[1] ?? material.name;
  return verdict && { material: name, layer: verdict.layer };
}

function signature(meshes: readonly AbstractMesh[], near: boolean) {
  let h = near ? 1 : 2;
  for (const mesh of meshes) if (!mesh.isDisposed()) h = (Math.imul(h, 31) + mesh.uniqueId) | 0;
  return h;
}

function boundsOf(meshes: readonly AbstractMesh[]): Tile['bounds'] {
  const out: Tile['bounds'] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const mesh of meshes) {
    if (mesh.isDisposed() || !mesh.getTotalVertices()) continue;
    worldMatrix(mesh);
    const { minimumWorld: a, maximumWorld: b } = mesh.getBoundingInfo().boundingBox;
    out[0] = Math.min(out[0], a.x);
    out[1] = Math.min(out[1], a.z);
    out[2] = Math.max(out[2], b.x);
    out[3] = Math.max(out[3], b.z);
  }
  return out;
}

export const overlaps = (b: Tile['bounds'], x0: number, z0: number, x1: number, z1: number) =>
  b[0] <= x1 && b[2] >= x0 && b[1] <= z1 && b[3] >= z0;

/** Babylon does not refresh ancestors that have not been rendered yet. */
function worldMatrix(node: Node): Matrix {
  if (node.parent) worldMatrix(node.parent);
  return node.computeWorldMatrix(true);
}

/** Converts one tile to a world-space triangle index, yielding between small slices. */
export function* indexTile(tile: Tile, out: TileIndex): Generator<void> {
  for (const mesh of tile.meshes) {
    if (mesh.isDisposed() || !mesh.getTotalVertices()) continue;
    const kind = semantic(mesh);
    if (!kind || !relevant(kind.material, kind.layer)) continue;
    const local = mesh.getVerticesData('position');
    const indices = mesh.getIndices();
    if (!local || !indices) continue;
    const m = worldMatrix(mesh).m;
    const positions = new Float32Array(local.length);
    for (let i = 0; i < local.length; i += 3) {
      const x = local[i]!,
        y = local[i + 1]!,
        z = local[i + 2]!;
      positions[i] = x * m[0]! + y * m[4]! + z * m[8]! + m[12]!;
      positions[i + 1] = x * m[1]! + y * m[5]! + z * m[9]! + m[13]!;
      positions[i + 2] = x * m[2]! + y * m[6]! + z * m[10]! + m[14]!;
      if (i % (VERTICES_PER_SLICE * 3) === VERTICES_PER_SLICE * 3 - 3) yield;
    }
    const soup = out.soups.push({ positions, indices, ...kind, near: tile.near }) - 1;
    for (let i = 0; i < indices.length; i += INDICES_PER_SLICE) {
      indexTriangles(out, soup, i, Math.min(indices.length, i + INDICES_PER_SLICE));
      yield;
    }
  }
}

/** Syncs `tiles` with the world; `forget` runs for each replaced or removed tile. */
export function scanTiles(
  tiles: Map<string, Tile>,
  current: LoadedWorld,
  forget: (tile: Tile) => void,
): boolean {
  let changed = false;
  const next = new Map<string, { meshes: readonly AbstractMesh[]; near: boolean }>();
  const owned = new Set<AbstractMesh>();
  for (const [id, meshes] of current.chunkMeshes) {
    next.set(id, { meshes, near: current.chunkVariants.get(id) === 'near' });
    for (const mesh of meshes) owned.add(mesh);
  }
  const shell = current.staticMeshes.filter(mesh => !owned.has(mesh));
  if (shell.length) next.set(SHELL, { meshes: shell, near: false });
  for (const [id, tile] of tiles) {
    if (next.has(id)) continue;
    forget(tile);
    tiles.delete(id);
    changed = true;
  }
  for (const [id, { meshes, near }] of next) {
    const hash = signature(meshes, near);
    const old = tiles.get(id);
    if (old?.hash === hash) {
      old.meshes = meshes;
      continue;
    }
    if (old) forget(old);
    tiles.set(id, { meshes, near, hash, bounds: boundsOf(meshes), keys: new Set() });
    changed = true;
  }
  return changed;
}

/** Whether any tile's meshes left the world since the last scan. */
export function tilesRemoved(tiles: Map<string, Tile>, current: LoadedWorld) {
  for (const [id, tile] of tiles)
    if (id !== SHELL && current.chunkMeshes.get(id) !== tile.meshes) return true;
  return false;
}
