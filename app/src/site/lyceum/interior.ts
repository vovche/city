// Builds the whole interior in code as one mesh. Loaded only when the player comes to the lyceum.
import '@babylonjs/core/Engines/Extensions/engine.dynamicTexture';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { ATLAS_SIZE } from '../cathedral/atlas';
import { createMaterials } from '../cathedral/materials';
import type { Interior } from '../indoor/site';
import { decor } from './decor';
import { createPen } from './draw';
import { furniture } from './furniture';
import { ITEMS } from './items';
import { paintPictures } from './pictures';
import { CENTRE, PLINTH } from './plan';
import { floors, railings, roof, walls } from './shell';
import { stairs } from './stairs';

/** Furniture pieces drawn between two breaths. */
const BATCH = 80;

export async function buildInterior(
  scene: Scene,
  groundY: number,
  small: boolean,
): Promise<Interior> {
  // Each pause lets the loading screen draw.
  const breathe = (): Promise<void> => new Promise(done => setTimeout(done, 0));
  const pixels = small ? ATLAS_SIZE / 2 : ATLAS_SIZE;
  const texture = new DynamicTexture('lyceum-atlas', pixels, scene, true);
  const pictures = paintPictures(texture.getContext() as CanvasRenderingContext2D, pixels);
  texture.update(true);
  texture.anisotropicFilteringLevel = 8;
  await breathe();
  const pen = createPen(pictures.white);
  const steps = [
    () => floors(pen, pictures),
    () => walls(pen),
    () => roof(pen),
    () => railings(pen),
    () => stairs(pen),
    () => decor(pen, pictures),
  ];
  for (let from = 0; from < ITEMS.length; from += BATCH)
    steps.push(() => furniture(pen, pictures, from, from + BATCH));
  for (const step of steps) {
    step();
    await breathe();
  }
  const materials = createMaterials(scene, texture);
  const root = new TransformNode('lyceum-interior', scene);
  root.position.set(CENTRE.x, groundY + PLINTH, CENTRE.z);
  const mesh = pen.builder.toMesh('lyceum-surfaces', scene);
  mesh.material = materials.surface;
  mesh.parent = root;
  mesh.isPickable = false;
  root.computeWorldMatrix(true);
  const toLocal = Matrix.Invert(root.getWorldMatrix());
  const observer = scene.onBeforeRenderObservable.add(() => {
    const eye = scene.activeCamera?.globalPosition;
    if (eye) materials.update(Vector3.TransformCoordinates(eye, toLocal), 0);
  });
  await materials.surface.forceCompilationAsync(mesh).catch(() => undefined);
  return {
    meshes: [mesh],
    dispose() {
      scene.onBeforeRenderObservable.remove(observer);
      mesh.dispose();
      root.dispose();
      materials.dispose();
      texture.dispose();
    },
  };
}
