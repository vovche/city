// The strip of lawn from the edge of the school yard down to the town's land (see school-yard).
import type { Material } from '@babylonjs/core/Materials/material';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { SKIRT_M, SLOPE, YARD, yardHeight } from './school-yard';

/** bell's lawn texture repeats every 3 m. */
const TEXTURE_M = 3;
const XS = [YARD.x0 - SKIRT_M, YARD.x0, -30, 0, 30, YARD.x1, YARD.x1 + SKIRT_M];
const ZS = [YARD.z0 - SKIRT_M, YARD.z0, -43, SLOPE.z0, -1.6, SLOPE.z1, YARD.z1, YARD.z1 + SKIRT_M];

export function createSchoolSkirt(scene: Scene, material: Material): Mesh {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i + 1 < XS.length; i++)
    for (let j = 0; j + 1 < ZS.length; j++) {
      const [x0, x1, z0, z1] = [XS[i]!, XS[i + 1]!, ZS[j]!, ZS[j + 1]!];
      // The model draws the yard itself; the front is level with the land already.
      const inside = x0 >= YARD.x0 && x1 <= YARD.x1 && z0 >= YARD.z0 && z1 <= YARD.z1;
      if (inside || z0 >= SLOPE.z1) continue;
      const base = positions.length / 3;
      for (const [x, z] of [
        [x0, z0],
        [x1, z0],
        [x0, z1],
        [x1, z1],
      ] as const) {
        positions.push(x, yardHeight(x, z)!, z);
        uvs.push(x / TEXTURE_M, z / TEXTURE_M);
      }
      indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.uvs = uvs;
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals, { useRightHandedSystem: true });
  data.normals = normals;
  const mesh = new Mesh('school-site/skirt', scene);
  data.applyToMesh(mesh);
  mesh.material = material;
  mesh.isPickable = false;
  return mesh;
}
