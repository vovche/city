// The helipad marking on the ground; the caller puts `pad` at the site.
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { box, merge, paint, type Rgb } from './helicopter-parts';

const GREEN: Rgb = [0.13, 0.22, 0.19];
const MARK: Rgb = [0.9, 0.9, 0.82];

export function createHelipad(scene: Scene): { pad: TransformNode; dispose(): void } {
  const pad = new TransformNode('heli/pad', scene);
  const material = new StandardMaterial('heli/pad', scene);
  material.diffuseColor = Color3.White();
  material.specularColor = new Color3(0.06, 0.06, 0.06);
  const disc = paint(
    MeshBuilder.CreateCylinder(
      'heli/pad/disc',
      { height: 0.06, diameter: 14, tessellation: 24 },
      scene,
    ),
    GREEN,
  );
  merge(
    'heli/pad/marks',
    [
      disc,
      box(scene, [0.42, 0.025, 3.2], [-0.85, 0.04, 0], MARK),
      box(scene, [0.42, 0.025, 3.2], [0.85, 0.04, 0], MARK),
      box(scene, [1.28, 0.025, 0.42], [0, 0.04, 0], MARK),
    ],
    material,
    pad,
  );
  return {
    pad,
    dispose() {
      pad.dispose(false, false);
      material.dispose();
    },
  };
}
