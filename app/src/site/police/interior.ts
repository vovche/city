// Builds the station in code: one mesh for the rooms, the doors, and the people in them. Loaded
// only when the player comes near.
import '@babylonjs/core/Engines/Extensions/engine.dynamicTexture';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { createMaterials } from '../cathedral/materials';
import { createBodyLight } from './body-light';
import type { Interior } from '../indoor/site';
import { createDoors, type Doors } from './doors';
import { createPen } from './draw';
import { furniture } from './furniture';
import { createPeople, type People } from './people';
import { paintPictures } from './pictures';
import { MESH_YAW, ORIGIN } from './plan';
import { shell } from './shell';

const ATLAS_PX = 2048;
const MAX_STEP_S = 0.1;

export interface StationInterior extends Interior {
  doors: Doors;
  people: People;
}

export async function buildInterior(
  scene: Scene,
  groundY: number,
  small: boolean,
  night: () => boolean,
): Promise<StationInterior> {
  const bodies = createBodyLight(scene, night);
  const pixels = small ? ATLAS_PX / 2 : ATLAS_PX;
  const texture = new DynamicTexture('police-atlas', pixels, scene, true);
  const pictures = paintPictures(texture.getContext() as CanvasRenderingContext2D, pixels);
  texture.update(true);
  texture.anisotropicFilteringLevel = 8;
  const pen = createPen(pictures.white);
  shell(pen, pictures);
  furniture(pen, pictures);
  const materials = createMaterials(scene, texture);
  const root = new TransformNode('police-interior', scene);
  root.position.set(ORIGIN.x, groundY, ORIGIN.z);
  root.rotation.y = MESH_YAW;
  const mesh = pen.builder.toMesh('police-surfaces', scene);
  mesh.material = materials.surface;
  mesh.parent = root;
  mesh.isPickable = false;
  const doors = createDoors(scene, root, pictures.white, materials.surface);
  const people = await createPeople(scene);
  root.computeWorldMatrix(true);
  const toLocal = Matrix.Invert(root.getWorldMatrix());
  const observer = scene.onBeforeRenderObservable.add(() => {
    // Left the house: the bodies are the town's again.
    if (!mesh.isEnabled()) return bodies.restore();
    bodies.apply();
    const dt = Math.min(MAX_STEP_S, scene.getEngine().getDeltaTime() / 1000);
    doors.step(dt);
    people.step(dt, groundY);
    const eye = scene.activeCamera?.globalPosition;
    if (eye) materials.update(Vector3.TransformCoordinates(eye, toLocal), 0);
  });
  await materials.surface.forceCompilationAsync(mesh).catch(() => undefined);
  return {
    meshes: [mesh, ...doors.meshes, ...people.meshes],
    doors,
    people,
    dispose() {
      scene.onBeforeRenderObservable.remove(observer);
      bodies.restore();
      people.dispose();
      doors.dispose();
      mesh.dispose();
      root.dispose();
      materials.dispose();
      texture.dispose();
    },
  };
}
