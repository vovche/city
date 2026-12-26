// A bus stop beside the road: a sign with the route numbers and, where the map has none, a
// shelter. Local -z is the way of the outbound buses, the road lies towards -x.
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { boardMesh } from './bus-board';
import { boxMesh, type Box, type Colour } from './bus-parts';

const POST: Colour = [0.55, 0.57, 0.6];
const BLUE: Colour = [0.09, 0.3, 0.65];
const WOOD: Colour = [0.55, 0.36, 0.18];
const WALL: Colour = [0.3, 0.55, 0.7];
const RIB: Colour = [0.24, 0.46, 0.62];
const ROOF: Colour = [0.45, 0.5, 0.55];
const YELLOW: Colour = [0.95, 0.8, 0.25];
const WHITE: Colour = [0.93, 0.93, 0.88];
const CONCRETE: Colour = [0.62, 0.61, 0.58];
const PLATE_Y_M = 2.3;

export interface StopModel {
  readonly root: TransformNode;
  dispose(): void;
}

/**
 * The village shelter of painted corrugated metal with an embroidery band, open to the road
 * (-x). Its middle is at (x, z); it is 3.4 m along the road.
 */
function shelterBoxes(x: number, z: number): Box[] {
  const back = x + 0.65;
  const boxes: Box[] = [
    [CONCRETE, 1.7, 0.16, 3.6, x, 0.02, z],
    [ROOF, 1.9, 0.08, 3.8, x - 0.1, 2.56, z],
    [WALL, 0.05, 2.0, 3.3, back, 1.2, z],
    [WALL, 0.06, 0.28, 3.4, x - 0.62, 2.34, z],
    [WOOD, 0.34, 0.07, 2.2, x + 0.35, 0.52, z],
    [WOOD, 0.06, 0.3, 2.2, x + 0.55, 0.86, z],
    [POST, 0.3, 0.42, 0.08, x + 0.35, 0.3, z - 0.8],
    [POST, 0.3, 0.42, 0.08, x + 0.35, 0.3, z + 0.8],
    // The bin beside the sign.
    [POST, 0.3, 0.45, 0.3, x - 1.6, 0.5, z - 2.3],
    [POST, 0.06, 0.3, 0.06, x - 1.6, 0.15, z - 2.3],
  ];
  for (const side of [-1.65, 1.65]) boxes.push([WALL, 0.9, 2.0, 0.05, x + 0.2, 1.2, z + side]);
  for (const dz of [-1.65, 1.65])
    for (const dx of [-0.6, 0.65]) boxes.push([RIB, 0.08, 2.5, 0.08, x + dx, 1.25, z + dz]);
  // Ribs of the sheets and the little diamonds of the ornament.
  for (let dz = -1.4; dz <= 1.41; dz += 0.35)
    boxes.push([RIB, 0.02, 1.95, 0.05, back - 0.035, 1.2, z + dz]);
  for (let i = 0; i <= 10; i++) {
    const at = z - 1.5 + i * 0.3;
    const colour = i % 2 ? WHITE : YELLOW;
    boxes.push([colour, 0.02, 0.12, 0.12, x - 0.66, 2.34, at]);
    boxes.push([colour, 0.02, 0.09, 0.09, back - 0.06, 2.0, at]);
  }
  return boxes;
}

export function createStopModel(
  scene: Scene,
  name: string,
  numbers: string,
  shelter: boolean,
): StopModel {
  const root = new TransformNode('bus/stop', scene);
  const own: Mesh[] = [];
  const add = (mesh: Mesh): Mesh => {
    mesh.parent = root;
    own.push(mesh);
    return mesh;
  };
  const solid: Box[] = [
    [POST, 0.09, 1.9, 0.09, 0, 0.95, 0],
    [BLUE, 0.74, 0.82, 0.05, 0, PLATE_Y_M, 0],
  ];
  if (shelter) solid.push(...shelterBoxes(2, 3.2));
  add(boxMesh(scene, 'bus/stop-frame', solid));
  const text = { lines: [`А ${numbers}`, name], paper: '#ffffff', ink: '#14438f' };
  // Readable from both ways along the road.
  for (const way of [1, -1]) {
    const plate = add(boardMesh(scene, `bus/stop-${way}`, 0.68, 0.74, text));
    plate.rotation.y = way > 0 ? 0 : Math.PI;
    plate.position.set(0, PLATE_Y_M, -0.06 * way);
  }
  return {
    root,
    dispose() {
      for (const mesh of own) mesh.dispose();
      root.dispose();
    },
  };
}
