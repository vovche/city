// The street furniture of a loaded tile as plain arrays: which triangles of which mesh are poles,
// fences, lamps, with positions in the world.
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { batchParts } from '../render/batch-parts';
import { propFamily } from './prop-families';
import type { PropSource } from './prop-objects';
import type { ShardSource } from './shards';
import { vertexColumn } from './vertex-column';

/** Tile meshes; hero buildings and landmarks have furniture of their own that belongs to them. */
const TILE_MESH = /^(static\/okhtyrka\/|outdoor\/batch\/)/;

/** Runs of triangles by material: one for a plain mesh, several for a merged one. */
function runsOf(mesh: AbstractMesh): { material: string; first: number; count: number }[] {
  const parts = batchParts(mesh) ?? [
    { material: mesh.material?.name ?? '', indices: mesh.getTotalIndices() },
  ];
  let at = 0;
  return parts.map(({ material, indices }) => {
    const run = { material, first: at / 3, count: indices / 3 };
    at += indices;
    return run;
  });
}

const isTileProp = (mesh: AbstractMesh): mesh is Mesh =>
  mesh instanceof Mesh &&
  TILE_MESH.test(mesh.name) &&
  runsOf(mesh).some(({ material }) => propFamily(material));

export const propMeshes = (meshes: readonly AbstractMesh[]): Mesh[] => meshes.filter(isTileProp);

/** Vertices moved to the world between two breaks. */
const STRIDE = 4096;

/** Positions of the mesh in the world, a fresh array. */
function* worldPositions(mesh: Mesh): Generator<void, Float32Array | null> {
  const local = mesh.getVerticesData(VertexBuffer.PositionKind, true, true);
  if (!local) return null;
  const m = mesh.computeWorldMatrix().m;
  yield;
  const world = new Float32Array(local.length);
  for (let i = 0; i < world.length; i += 3) {
    if (i % (STRIDE * 3) === 0) yield;
    const x = local[i]!;
    const y = local[i + 1]!;
    const z = local[i + 2]!;
    world[i] = x * m[0]! + y * m[4]! + z * m[8]! + m[12]!;
    world[i + 1] = x * m[1]! + y * m[5]! + z * m[9]! + m[13]!;
    world[i + 2] = x * m[2]! + y * m[6]! + z * m[10]! + m[14]!;
  }
  return world;
}

/** Reads one mesh, a little at a time. */
export function* readPropSources(mesh: Mesh): Generator<void, PropSource<Mesh>[]> {
  const indices = mesh.getIndices();
  const positions = indices && (yield* worldPositions(mesh));
  if (!indices || !positions) return [];
  const soup = { positions, indices };
  yield;
  const uvs = mesh.getVerticesData(VertexBuffer.UVKind);
  return runsOf(mesh).flatMap(({ material, first, count }) => {
    const family = propFamily(material);
    if (!family) return [];
    return [{ mesh, soup, uvs, material, family, firstTriangle: first, triangleCount: count }];
  });
}

const shardSources = new WeakMap<Mesh, ShardSource>();

/** Everything a flying copy needs, without touching the vertices: the first hit must not stutter. */
export function shardSource({ mesh, soup, uvs }: PropSource<Mesh>): ShardSource {
  let source = shardSources.get(mesh);
  if (source) return source;
  source = {
    positions: soup.positions,
    normals: vertexColumn(mesh, VertexBuffer.NormalKind),
    matrix: Float32Array.from(mesh.getWorldMatrix().m),
    uvs,
    colors: vertexColumn(mesh, VertexBuffer.ColorKind),
    indices: soup.indices,
  };
  shardSources.set(mesh, source);
  return source;
}
