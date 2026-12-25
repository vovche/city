// Two cones of fire behind the exhausts while the nitro burns: unlit, no particles.
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { effectMaterial } from '../effect-mesh';

const SIDE_M = 0.45;
const BACK_M = 2.35;
const UP_M = 0.42;
const LENGTH_M = 1.1;
const WIDTH_M = 0.26;
const FLICKER = 0.35;
const ALPHA = 0.9;
const BASE_RGBA = [1, 0.34, 0.02, 1];
const TIP_RGBA = [1, 0.85, 0.15, 1];

export interface Flames {
  show(pose: { x: number; y: number; z: number; yaw: number } | null): void;
  dispose(): void;
}

export function createFlames(scene: Scene): Flames {
  // Coloured by its vertices, as the other effect meshes are: the city's light ignores the
  // material colour.
  const material = effectMaterial(scene, 'nitro/flame', Color3.White());
  material.alpha = ALPHA;
  const cones: Mesh[] = [-1, 1].map(side => {
    const cone = CreateCylinder(
      `nitro/flame${side}`,
      { height: 1, diameterTop: 0, diameterBottom: WIDTH_M, tessellation: 8 },
      scene,
    );
    const positions = cone.getVerticesData(VertexBuffer.PositionKind)!;
    const colors: number[] = [];
    // Orange at the pipe, yellow at the tip.
    for (let i = 0; i < positions.length; i += 3)
      colors.push(...(positions[i + 1]! < 0 ? BASE_RGBA : TIP_RGBA));
    cone.setVerticesData(VertexBuffer.ColorKind, colors);
    cone.material = material;
    cone.isPickable = false;
    cone.alwaysSelectAsActiveMesh = true;
    cone.metadata = { side };
    cone.setEnabled(false);
    return cone;
  });

  return {
    show(pose) {
      for (const cone of cones) {
        cone.setEnabled(pose !== null);
        if (!pose) continue;
        const side = (cone.metadata as { side: number }).side * SIDE_M;
        const length = LENGTH_M * (1 + (Math.random() - 0.5) * FLICKER);
        const sin = Math.sin(pose.yaw);
        const cos = Math.cos(pose.yaw);
        const back = BACK_M + length / 2;
        cone.position.set(
          pose.x + sin * back + cos * side,
          pose.y + UP_M,
          pose.z + cos * back - sin * side,
        );
        // The cone's tip is its +y: tipped over to point backwards.
        cone.rotation.set(Math.PI / 2, pose.yaw, 0);
        cone.scaling.y = length;
      }
    },
    dispose() {
      for (const cone of cones) cone.dispose();
      material.dispose();
    },
  };
}
