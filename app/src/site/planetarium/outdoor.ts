// The street side: three steps up to the model's door, which stands on a plinth.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { MESH_YAW, ORIGIN, PLINTH_M } from './plan';

const STEPS = 3;
const TREAD_M = 0.3;
const WIDTH_M = 2;
/** The steps go this deep into the ground, which is not quite level. */
const FOOT_M = 0.4;

export function createOutdoor(scene: Scene, groundY: number) {
  const root = new TransformNode('planetarium-steps', scene);
  root.position.set(ORIGIN.x, groundY, ORIGIN.z);
  root.rotation.y = MESH_YAW;
  const material = new StandardMaterial('planetarium-steps', scene);
  material.diffuseColor = new Color3(0.5, 0.49, 0.47);
  material.specularColor = Color3.Black();
  const meshes = Array.from({ length: STEPS }, (_, i) => {
    const top = (PLINTH_M * (i + 1)) / STEPS;
    const depth = TREAD_M * (STEPS - i);
    const height = top + FOOT_M;
    const mesh = CreateBox('planetarium-step', { width: WIDTH_M, height, depth }, scene);
    mesh.position.set(0, top - height / 2, depth / 2);
    mesh.parent = root;
    mesh.material = material;
    mesh.isPickable = false;
    return mesh;
  });
  return {
    dispose() {
      for (const mesh of meshes) mesh.dispose();
      material.dispose();
      root.dispose();
    },
  };
}
