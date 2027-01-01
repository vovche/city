// Painted surfaces of the stadium: the boards with advertisements and the scoreboard.
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';

/** A painted sheet; `quad` hangs a strip of it somewhere, `shine` tells how much it glows. */
export function signSheet(parent: Mesh, name: string, h: number, shine: number) {
  const scene = parent.getScene();
  const surface = new Mesh('stadium/' + name, scene);
  surface.parent = parent;
  surface.isPickable = false;
  const texture = new DynamicTexture(name, { width: 1024, height: h }, scene, true);
  // The light of the town knows it by this name (render/light/babylon-light-kinds.ts).
  const mat = new StandardMaterial('stadium-sign/' + name, scene);
  mat.specularColor = Color3.Black();
  mat.backFaceCulling = false;
  mat.diffuseTexture = texture;
  mat.emissiveColor.setAll(shine);
  surface.material = mat;
  const positions: number[] = [],
    indices: number[] = [],
    uvs: number[] = [];
  function quad(
    x: number,
    y: number,
    z: number,
    dx: number,
    dz: number,
    size: number,
    row = 0,
    total = 1,
  ) {
    const i = positions.length / 3;
    positions.push(
      x - dx,
      y,
      z - dz,
      x + dx,
      y,
      z + dz,
      x + dx,
      y + size,
      z + dz,
      x - dx,
      y + size,
      z - dz,
    );
    const v = 1 - row / total;
    uvs.push(1, v - 1 / total, 0, v - 1 / total, 0, v, 1, v);
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  return {
    quad,
    ctx: texture.getContext() as CanvasRenderingContext2D,
    texture,
    material: mat,
    finish() {
      const data = new VertexData();
      const normals: number[] = [];
      VertexData.ComputeNormals(positions, indices, normals);
      Object.assign(data, { positions, indices, uvs, normals });
      data.applyToMesh(surface);
      texture.update();
    },
  };
}

/** A scoreboard is light itself, a board beside the pitch is only paint. */
export const SHINE = { paint: 0.12, screen: 1.1 } as const;

/** Background, letters, words. */
export type Ad = [back: string, front: string, text: string];

/** One strip of 128 pixels for each. */
export function paintAds(c: CanvasRenderingContext2D, ads: readonly Ad[]): void {
  ads.forEach(([back, front, text], i) => {
    c.fillStyle = back;
    c.fillRect(0, i * 128, 1024, 128);
    c.fillStyle = front;
    c.font = 'bold 63px sans-serif';
    c.textAlign = 'center';
    c.fillText(text, 512, i * 128 + 87, 940);
  });
}
