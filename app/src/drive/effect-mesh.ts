// The cheapest thing the city can draw: one unlit, vertex-coloured, see-through mesh with fixed
// buffers. Tyre marks, smoke, dust and sparks are such meshes; they leave the scene when empty.
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';

export function effectMaterial(scene: Scene, name: string, color: Color3): StandardMaterial {
  const material = new StandardMaterial(name, scene);
  material.disableLighting = true;
  material.emissiveColor = color;
  material.specularColor = Color3.Black();
  material.backFaceCulling = false;
  return material;
}

export function effectMesh(scene: Scene, name: string, vertices: number, indices: number[]): Mesh {
  const mesh = new Mesh(name, scene);
  const data = new VertexData();
  data.positions = new Float32Array(vertices * 3);
  data.colors = new Float32Array(vertices * 4).fill(0);
  data.normals = new Float32Array(vertices * 3).map((_, i) => (i % 3 === 1 ? 1 : 0));
  data.indices = indices;
  data.applyToMesh(mesh, true);
  mesh.hasVertexAlpha = true;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.doNotSyncBoundingInfo = true;
  mesh.setEnabled(false);
  return mesh;
}

/** Uploads both buffers while something is alive, and once more to clear them. */
export function showEffect(
  mesh: Mesh,
  alive: boolean,
  positions: Float32Array,
  colors: Float32Array,
): void {
  if (alive || mesh.isEnabled()) {
    mesh.updateVerticesData(VertexBuffer.PositionKind, positions);
    mesh.updateVerticesData(VertexBuffer.ColorKind, colors);
  }
  if (mesh.isEnabled() !== alive) mesh.setEnabled(alive);
}
