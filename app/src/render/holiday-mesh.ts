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
import { isPrint, PATCH, printRelief } from './holiday-prints';
import { SHAPES, type Part } from './holiday-shapes';

export interface Placed {
  shape: string;
  x: number;
  y: number;
  z: number;
  /** Lies along the ground: turns about x and z, rad. */
  tilt?: readonly [number, number];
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
  if (kind === 'snow')
    return CreateSphere(name, { diameterX: a, diameterY: b, diameterZ: c, segments: 20 }, scene);
  return CreateCylinder(
    name,
    { diameterTop: a, height: b, diameterBottom: c, tessellation: 9 },
    scene,
  );
}

/** Knobbly, and blue underneath, as packed snow is. */
function lumpy(data: VertexData, [a, b, c]: Part['size']): void {
  const positions = data.positions!;
  const colors = data.colors!;
  for (let i = 0; i < positions.length; i += 3) {
    const [x, y, z] = [positions[i]! / a, positions[i + 1]! / b, positions[i + 2]! / c];
    const knob =
      Math.sin(x * 19 + z * 7) * Math.sin(y * 17 + x * 5) * Math.sin(z * 23 + y * 11) * 0.09 +
      Math.sin(x * 41) * Math.sin(y * 37) * Math.sin(z * 43) * 0.04;
    for (let k = 0; k < 3; k++) positions[i + k]! *= 1 + knob;
    const tone = 0.86 + y * 0.2 + knob * 1.2;
    const c4 = (i / 3) * 4;
    for (let k = 0; k < 3; k++)
      colors[c4 + k] = Math.min(1, colors[c4 + k]! * (k === 2 ? 0.1 + tone * 0.9 : tone));
  }
  VertexData.ComputeNormals(positions, data.indices!, data.normals!);
}

/** The snow with the prints, and the dry grass that sticks out of it. */
function reliefData(shape: Parameters<typeof printRelief>[0]): VertexData {
  const data = new VertexData();
  Object.assign(data, printRelief(shape));
  data.normals = [];
  VertexData.ComputeNormals(data.positions!, data.indices!, data.normals);
  return data;
}

function partData(part: Part, scene: Scene): VertexData {
  const source = primitive(part, scene);
  const data = VertexData.ExtractFromMesh(source, true, true);
  source.dispose();
  data.uvs = null;
  const count = data.positions!.length / 3;
  data.colors = Array.from({ length: count }, () => [...part.colour, 1]).flat();
  if (part.kind === 'snow') lumpy(data, part.size);
  const [rx, ry, rz] = part.turn ?? [0, 0, 0];
  data.transform(Matrix.RotationYawPitchRoll(ry, rx, rz).multiply(Matrix.Translation(...part.at)));
  return data;
}

const TUFTS = [[-0.42, -0.5], [0.46, 0.15], [-0.38, 0.6]] as const; // prettier-ignore

function piecesOf(shape: string, scene: Scene): VertexData[] {
  if (!isPrint(shape)) return SHAPES[shape]!.map(part => partData(part, scene));
  const tufts = TUFTS.flatMap(([x, z]) =>
    SHAPES.dryGrass!.map(part => {
      const at = [part.at[0] + x * PATCH.wide, part.at[1], part.at[2] + z * PATCH.long] as const;
      return partData({ ...part, at }, scene);
    }),
  );
  return [reliefData(shape), ...tufts];
}

function build(shape: string, scene: Scene, material: StandardMaterial): Mesh {
  let whole: VertexData | null = null;
  for (const data of piecesOf(shape, scene)) {
    if (whole) whole.merge(data, true);
    else whole = data;
  }
  const mesh = new Mesh(`holiday/${shape}`, scene);
  whole!.applyToMesh(mesh);
  mesh.material = material;
  if (isPrint(shape)) {
    // The snow round the prints is see-through towards its rim, yet hides what is behind it.
    mesh.hasVertexAlpha = true;
    const soft = material.clone('holiday');
    soft.forceDepthWrite = true;
    mesh.material = soft;
  }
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
        list.forEach(({ x, y, z, tilt: [rx, rz] = [0, 0] }, i) =>
          Matrix.RotationYawPitchRoll(0, rx, rz)
            .multiply(Matrix.Translation(x, y, z))
            .copyToArray(matrices, i * 16),
        );
        mesh.thinInstanceSetBuffer('matrix', matrices, 16);
      }
    },
    dispose() {
      for (const mesh of meshes.values()) {
        if (mesh.material !== material) mesh.material?.dispose();
        mesh.dispose();
      }
      material.dispose();
    },
  };
}
