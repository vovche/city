// Coloured boxes of the stadium gathered into one draw.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';

export type Box = (
  x: number,
  y: number,
  z: number,
  l: number,
  h: number,
  w: number,
  color: number,
  /** About the upright: 0 lays the length along x. */
  angle?: number,
) => void;

export function boxBatch() {
  const positions: number[] = [],
    indices: number[] = [],
    colors: number[] = [],
    normals: number[] = [];
  const box: Box = (x, y, z, l, h, w, color, angle = 0) => {
    const off = positions.length / 3;
    const c = Math.cos(angle),
      s = Math.sin(angle);
    for (const dy of [-1, 1])
      for (const dz of [-1, 1])
        for (const dx of [-1, 1]) {
          positions.push(
            x + (dx * l * c - dz * w * s) / 2,
            y + (dy * h) / 2,
            z + (dx * l * s + dz * w * c) / 2,
          );
          colors.push((color >> 16) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255, 1);
        }
    for (const v of [
      0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1,
      3, 5, 3, 7, 5,
    ])
      indices.push(v + off);
  };
  return {
    box,
    /** `flat`: every face has its own shade, for big smooth boards; else the corners are soft. */
    finish(name: string, scene: Scene, flat = false): Mesh {
      const mesh = new Mesh(name, scene);
      const data = new VertexData();
      VertexData.ComputeNormals(positions, indices, normals);
      Object.assign(data, { positions, indices, colors, normals });
      data.applyToMesh(mesh);
      if (flat) mesh.convertToFlatShadedMesh();
      const mat = new StandardMaterial(name === 'stadium/stands' ? 'stadium/steel' : name, scene);
      mat.backFaceCulling = false;
      mat.specularColor = Color3.Black();
      mat.emissiveColor = Color3.FromInts(75, 75, 75);
      mesh.material = mat;
      mesh.isPickable = false;
      return mesh;
    },
  };
}
