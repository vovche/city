// The hang glider: a swept sail on its tubes with the control frame under it. The origin is on the
// ground between the pilot's feet; the nose looks to -z.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { addBar, type Point } from './bridge-railing-geometry';

const WING_M = 2.2;
const NOSE: Point = [0, WING_M + 0.25, -1.5];
const TAIL: Point = [0, WING_M, 0.7];
const TIPS: Point[] = [
  [-4.6, WING_M + 0.05, 1.1],
  [4.6, WING_M + 0.05, 1.1],
];
/** The stripes of the sail, from the middle out. */
const COLOURS = [
  new Color3(0.95, 0.75, 0.05),
  new Color3(0.9, 0.25, 0.08),
  new Color3(0.08, 0.35, 0.8),
];

export interface HangGliderModel {
  show(x: number, y: number, z: number, yaw: number, bank: number, pitch: number): void;
  dispose(): void;
}

export function createHangGlider(scene: Scene): HangGliderModel {
  const root = new TransformNode('hang-glider', scene);
  const materials: StandardMaterial[] = [];
  const add = (name: string, colour: Color3, positions: number[], indices: number[]): void => {
    const material = new StandardMaterial(`hang-glider-${name}`, scene);
    material.diffuseColor = colour;
    material.emissiveColor = colour.scale(0.25);
    material.backFaceCulling = false;
    materials.push(material);
    const data = new VertexData();
    data.positions = positions;
    data.indices = indices;
    const normals: number[] = [];
    VertexData.ComputeNormals(positions, indices, normals, { useRightHandedSystem: true });
    data.normals = normals;
    const mesh = new Mesh(`hang-glider-${name}`, scene);
    data.applyToMesh(mesh);
    mesh.material = material;
    mesh.isPickable = false;
    mesh.parent = root;
  };
  const along = (a: Point, b: Point, t: number): Point => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
  COLOURS.forEach((colour, band) => {
    const positions: number[] = [];
    const indices: number[] = [];
    const from = band / COLOURS.length;
    const to = (band + 1) / COLOURS.length;
    for (const tip of TIPS) {
      const base = positions.length / 3;
      for (const p of [
        along(NOSE, tip, from),
        along(NOSE, tip, to),
        along(TAIL, tip, to),
        along(TAIL, tip, from),
      ])
        positions.push(...p);
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    add(`sail-${band}`, colour, positions, indices);
  });
  const positions: number[] = [];
  const indices: number[] = [];
  const tube = (a: Point, b: Point): void => addBar(positions, indices, a, b, 0.05);
  tube(NOSE, TAIL);
  for (const tip of TIPS) tube(NOSE, tip);
  const apex: Point = [0, WING_M, -0.2];
  const left: Point = [-0.75, 0.95, -0.65];
  const right: Point = [0.75, 0.95, -0.65];
  tube(apex, left);
  tube(apex, right);
  tube(left, right);
  add('tubes', new Color3(0.55, 0.57, 0.6), positions, indices);

  return {
    show(x, y, z, yaw, bank, pitch) {
      root.position.set(x, y, z);
      root.rotation.set(pitch, yaw, bank);
    },
    dispose() {
      root.dispose();
      for (const material of materials) material.dispose();
    },
  };
}
