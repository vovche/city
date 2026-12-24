// Draws the bodies that broke off: one mesh per source material, rewritten while something moves.
// The meshes use the tiles' own materials, so a flying fence looks like the standing one. An empty
// one goes at once: a material that is still bound would keep its unloaded tile's textures.
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import type { Material } from '@babylonjs/core/Materials/material';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import type { RigidBody } from './rigid-body';
import { VERTEX } from './shards';

/** Vertices one material can have in the air; a fence plank has about twelve. */
const CAPACITY = 2400;

export interface DebrisBody extends RigidBody {
  /** Vertices in body axes by source mesh. */
  readonly shards: readonly { of: AbstractMesh; vertices: Float32Array }[];
  /** The broken thing it came from. */
  readonly key: string;
}

interface Pool {
  readonly mesh: Mesh;
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly uvs: Float32Array | null;
  readonly colors: Float32Array | null;
  used: number;
  shown: number;
}

export interface DebrisMeshes {
  /** Redraws all bodies; `repacked` when bodies came or went. */
  draw(bodies: readonly DebrisBody[], repacked: boolean): void;
  dispose(): void;
}

export function createDebrisMeshes(scene: Scene): DebrisMeshes {
  const pools = new Map<Material, Pool>();

  const createPool = (source: AbstractMesh, material: Material): Pool => {
    const positions = new Float32Array(CAPACITY * 3);
    const normals = new Float32Array(CAPACITY * 3);
    const data = new VertexData();
    data.positions = positions;
    data.normals = normals;
    data.indices = Array.from({ length: CAPACITY }, (_, i) => i);
    const uvs = source.isVerticesDataPresent(VertexBuffer.UVKind)
      ? (data.uvs = new Float32Array(CAPACITY * 2))
      : null;
    const colors = source.isVerticesDataPresent(VertexBuffer.ColorKind)
      ? (data.colors = new Float32Array(CAPACITY * 4))
      : null;
    const mesh = new Mesh(`debris/${material.name}`, scene);
    data.applyToMesh(mesh, true);
    mesh.metadata = { ...(source.metadata as object | null), debris: true };
    mesh.sideOrientation = (source as Mesh).sideOrientation;
    mesh.material = material;
    mesh.isPickable = false;
    mesh.receiveShadows = source.receiveShadows;
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.doNotSyncBoundingInfo = true;
    mesh.freezeWorldMatrix();
    return {
      mesh,
      positions,
      normals,
      uvs: uvs as Float32Array | null,
      colors: colors as Float32Array | null,
      used: 0,
      shown: 0,
    };
  };

  const poolOf = (source: AbstractMesh): Pool | null => {
    const { material } = source;
    if (!material) return null;
    let pool = pools.get(material);
    if (!pool) pools.set(material, (pool = createPool(source, material)));
    return pool;
  };

  const write = (
    { positions, normals, uvs, colors, used }: Pool,
    body: RigidBody,
    vertices: Float32Array,
    repacked: boolean,
  ): void => {
    const { r, x, y, z } = body;
    const count = vertices.length / VERTEX;
    for (let i = 0; i < count; i++) {
      const v = i * VERTEX;
      const p = (used + i) * 3;
      const a = vertices[v]!;
      const b = vertices[v + 1]!;
      const c = vertices[v + 2]!;
      const na = vertices[v + 3]!;
      const nb = vertices[v + 4]!;
      const nc = vertices[v + 5]!;
      positions[p] = x + r[0]! * a + r[1]! * b + r[2]! * c;
      positions[p + 1] = y + r[3]! * a + r[4]! * b + r[5]! * c;
      positions[p + 2] = z + r[6]! * a + r[7]! * b + r[8]! * c;
      normals[p] = r[0]! * na + r[1]! * nb + r[2]! * nc;
      normals[p + 1] = r[3]! * na + r[4]! * nb + r[5]! * nc;
      normals[p + 2] = r[6]! * na + r[7]! * nb + r[8]! * nc;
      if (!repacked) continue;
      if (uvs) uvs.set(vertices.subarray(v + 6, v + 8), (used + i) * 2);
      if (colors) colors.set(vertices.subarray(v + 8, v + 12), (used + i) * 4);
    }
  };

  return {
    draw(bodies, repacked) {
      for (const pool of pools.values()) pool.used = 0;
      for (const body of bodies)
        for (const { of, vertices } of body.shards) {
          const pool = poolOf(of);
          const count = vertices.length / VERTEX;
          if (!pool || pool.used + count > CAPACITY) continue;
          write(pool, body, vertices, repacked);
          pool.used += count;
        }
      for (const [material, pool] of pools) {
        const { mesh, positions, normals, uvs, colors, used, shown } = pool;
        if (used === 0) {
          mesh.dispose(false, false);
          pools.delete(material);
          continue;
        }
        positions.fill(0, used * 3, Math.max(used, shown) * 3);
        pool.shown = used;
        mesh.updateVerticesData(VertexBuffer.PositionKind, positions);
        mesh.updateVerticesData(VertexBuffer.NormalKind, normals);
        if (repacked && uvs) mesh.updateVerticesData(VertexBuffer.UVKind, uvs);
        if (repacked && colors) mesh.updateVerticesData(VertexBuffer.ColorKind, colors);
      }
    },
    dispose() {
      for (const { mesh } of pools.values()) mesh.dispose(false, false);
      pools.clear();
    },
  };
}
