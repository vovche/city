// Boxes and discs of one colour, joined into a single mesh: what the buses and their stops are
// made of. One shared material per scene; the colour is in the vertices.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';

export type Colour = readonly [number, number, number];
/** Size and middle of a box, and its colour. */
export type Box = [Colour, number, number, number, number, number, number];

const paints = new WeakMap<Scene, Map<string, StandardMaterial>>();

function paint(scene: Scene, glass: boolean): StandardMaterial {
  let kinds = paints.get(scene);
  if (!kinds) paints.set(scene, (kinds = new Map()));
  const key = glass ? 'glass' : 'solid';
  let made = kinds.get(key);
  if (!made) {
    made = new StandardMaterial(`bus/${key}`, scene);
    made.diffuseColor = Color3.White();
    // The inside of a bus is in the shadow of its own roof: it keeps some light of its own.
    made.emissiveColor = new Color3(0.16, 0.16, 0.16);
    made.specularColor = new Color3(0.08, 0.08, 0.08);
    made.backFaceCulling = false;
    if (glass) made.alpha = 0.16;
    kinds.set(key, made);
  }
  return made;
}

function coloured(mesh: Mesh, colour: Colour): VertexData {
  const data = VertexData.ExtractFromMesh(mesh, true, true);
  mesh.dispose();
  data.uvs = null;
  const count = data.positions!.length / 3;
  data.colors = Array.from({ length: count }, () => [...colour, 1]).flat();
  return data;
}

function joined(scene: Scene, name: string, parts: VertexData[], glass: boolean): Mesh {
  const [first, ...rest] = parts;
  for (const part of rest) first!.merge(part, true);
  const mesh = new Mesh(name, scene);
  first!.applyToMesh(mesh);
  mesh.material = paint(scene, glass);
  mesh.isPickable = false;
  return mesh;
}

export function boxMesh(scene: Scene, name: string, boxes: Box[], glass = false): Mesh {
  const parts = boxes.map(([colour, width, height, depth, x, y, z]) => {
    const data = coloured(CreateBox('part', { width, height, depth }, scene), colour);
    data.transform(Matrix.Translation(x, y, z));
    return data;
  });
  return joined(scene, name, parts, glass);
}

/** A wheel on its axle along x, with a light hub. */
export function wheelMesh(scene: Scene, name: string, radius: number): Mesh {
  const disc = (colour: Colour, diameter: number, height: number): VertexData => {
    const data = coloured(
      CreateCylinder('part', { diameter, height, tessellation: 18 }, scene),
      colour,
    );
    data.transform(Matrix.RotationZ(Math.PI / 2));
    return data;
  };
  const hub = disc([0.7, 0.72, 0.74], radius * 1.05, 0.36);
  const cap = coloured(
    CreateBox('part', { width: 0.38, height: 0.1, depth: radius }, scene),
    [0.3, 0.3, 0.32],
  );
  return joined(scene, name, [disc([0.06, 0.06, 0.07], radius * 2, 0.32), hub, cap], false);
}
