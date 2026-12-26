// A small board with text: route numbers on the buses, names on the stop signs.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import '@babylonjs/core/Engines/Extensions/engine.dynamicTexture';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';

const PX_PER_M = 220;

export interface BoardText {
  lines: string[];
  paper: string;
  ink: string;
}

export function boardMesh(
  scene: Scene,
  name: string,
  width: number,
  height: number,
  { lines, paper, ink }: BoardText,
): Mesh {
  const size = { width: Math.round(width * PX_PER_M), height: Math.round(height * PX_PER_M) };
  const texture = new DynamicTexture(name, size, scene, true);
  const context = texture.getContext() as CanvasRenderingContext2D;
  context.fillStyle = paper;
  context.fillRect(0, 0, size.width, size.height);
  context.fillStyle = ink;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const row = size.height / lines.length;
  lines.forEach((line, i) => {
    let px = row * 0.72;
    context.font = `bold ${px}px sans-serif`;
    px *= Math.min(1, (size.width * 0.92) / context.measureText(line).width);
    context.font = `bold ${px}px sans-serif`;
    context.fillText(line, size.width / 2, row * (i + 0.5));
  });
  texture.update(true);
  // The scene is right-handed: without this the plane shows its text mirrored.
  texture.uScale = -1;
  texture.uOffset = 1;
  const material = new StandardMaterial(name, scene);
  material.diffuseTexture = texture;
  // Lit by day and still readable at night.
  material.emissiveColor = new Color3(0.35, 0.35, 0.35);
  material.specularColor = Color3.Black();
  const mesh = CreatePlane(name, { width, height }, scene);
  mesh.material = material;
  mesh.isPickable = false;
  mesh.onDisposeObservable.add(() => material.dispose(false, true));
  return mesh;
}
