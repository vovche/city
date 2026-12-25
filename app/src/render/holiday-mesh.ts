// The quest things in the scene: one mesh of vertex colours for each kind, drawn as thin instances.
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { SHAPES, type Part } from './holiday-shapes';

export interface Placed {
  shape: string;
  x: number;
  y: number;
  z: number;
}

export interface HolidayThings {
  set(things: readonly Placed[]): void;
  dispose(): void;
}

function primitive({ kind, size: [a, b, c] }: Part, scene: Scene): Mesh {
  const name = 'holiday/part';
  if (kind === 'box') return CreateBox(name, { width: a, height: b, depth: c }, scene);
  if (kind === 'ball')
    return CreateSphere(name, { diameterX: a, diameterY: b, diameterZ: c, segments: 6 }, scene);
  return CreateCylinder(
    name,
    { diameterTop: a, height: b, diameterBottom: c, tessellation: 9 },
    scene,
  );
}

function build(shape: string, scene: Scene, material: StandardMaterial): Mesh {
  let whole: VertexData | null = null;
  for (const part of SHAPES[shape]!) {
    const source = primitive(part, scene);
    const data = VertexData.ExtractFromMesh(source, true, true);
    source.dispose();
    data.uvs = null;
    const count = data.positions!.length / 3;
    data.colors = Array.from({ length: count }, () => [...part.colour, 1]).flat();
    const [rx, ry, rz] = part.turn ?? [0, 0, 0];
    data.transform(
      Matrix.RotationYawPitchRoll(ry, rx, rz).multiply(Matrix.Translation(...part.at)),
    );
    if (whole) whole.merge(data, true);
    else whole = data;
  }
  const mesh = new Mesh(`holiday/${shape}`, scene);
  whole!.applyToMesh(mesh);
  mesh.material = material;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  return mesh;
}

export function createHolidayThings(scene: Scene): HolidayThings {
  const material = new StandardMaterial('holiday', scene);
  material.emissiveColor = new Color3(0.2, 0.2, 0.2);
  material.specularColor = Color3.Black();
  const meshes = new Map<string, Mesh>();
  return {
    set(things) {
      const byShape = new Map<string, Placed[]>();
      for (const thing of things) {
        const list = byShape.get(thing.shape);
        if (list) list.push(thing);
        else byShape.set(thing.shape, [thing]);
      }
      for (const shape of byShape.keys())
        if (!meshes.has(shape)) meshes.set(shape, build(shape, scene, material));
      for (const [shape, mesh] of meshes) {
        const list = byShape.get(shape);
        mesh.setEnabled(list !== undefined);
        if (!list) continue;
        const matrices = new Float32Array(list.length * 16);
        list.forEach(({ x, y, z }, i) => Matrix.Translation(x, y, z).copyToArray(matrices, i * 16));
        mesh.thinInstanceSetBuffer('matrix', matrices, 16);
      }
    },
    dispose() {
      for (const mesh of meshes.values()) mesh.dispose();
      material.dispose();
    },
  };
}
