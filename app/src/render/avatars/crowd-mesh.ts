// A mesh without vertex attributes: its shader fetches everything by gl_VertexID from textures.
import type { DataBuffer } from '@babylonjs/core/Buffers/dataBuffer';
import { BoundingInfo } from '@babylonjs/core/Culling/boundingInfo';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Geometry } from '@babylonjs/core/Meshes/geometry';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import type { Scene } from '@babylonjs/core/scene';

export interface AttributelessMesh {
  mesh: Mesh;
  /** Replaces the whole index list with the first `count` of `indices`. */
  upload(indices: Uint32Array, count: number): void;
  setCount(count: number): void;
  dispose(): void;
}

export function createAttributelessMesh(
  name: string,
  scene: Scene,
  indices: Uint32Array,
  dynamic: boolean,
): AttributelessMesh {
  const mesh = new Mesh(name, scene);
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.doNotSyncBoundingInfo = true;
  mesh.freezeWorldMatrix();
  const geometry = new Geometry(`${name}-geometry`, scene, undefined, dynamic, mesh);
  geometry.setIndices(indices, 0, dynamic);
  mesh.subMeshes = [];
  const part = new SubMesh(0, 0, 0, 0, 0, mesh, undefined, false);
  // Never read for culling: the mesh is always active, and what it draws is only known to the shader.
  part.setBoundingInfo(new BoundingInfo(Vector3.Zero(), Vector3.Zero()));
  const setCount = (count: number): void => {
    part.indexCount = count;
    mesh.isVisible = count > 0;
  };
  setCount(0);
  return {
    mesh,
    upload(list, count) {
      if (count > 0) {
        const buffer = geometry.getIndexBuffer() as DataBuffer;
        scene.getEngine().updateDynamicIndexBuffer(buffer, list.subarray(0, count));
      }
      setCount(count);
    },
    setCount,
    dispose: () => mesh.dispose(),
  };
}
