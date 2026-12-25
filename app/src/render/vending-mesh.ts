// The vending machine: one mesh of coloured boxes, drawn as thin instances in one call. It stands
// on the ground at its middle and looks to -z.
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';

export const MACHINE = { width: 0.95, depth: 0.7, height: 1.95 } as const;

type Rgb = readonly [number, number, number];
/** Box: size, middle, colour. The front is at negative z. */
type Box = readonly [Rgb, Rgb, Rgb];

const BODY: Rgb = [0.05, 0.36, 0.62];
const TRIM: Rgb = [0.95, 0.76, 0.1];
const DARK: Rgb = [0.05, 0.06, 0.08];
const GLASS: Rgb = [0.55, 0.78, 0.9];
const PALE: Rgb = [0.92, 0.93, 0.95];
const GOODS: readonly Rgb[] = [[0.85, 0.15, 0.1], [0.95, 0.65, 0.15], [0.2, 0.6, 0.25], [0.55, 0.25, 0.1]]; // prettier-ignore

function boxes(): Box[] {
  const { width: w, depth: d, height: h } = MACHINE;
  const front = -d / 2;
  const list: Box[] = [
    [[w, h - 0.1, d], [0, (h - 0.1) / 2 + 0.1, 0], BODY],
    [[w - 0.08, 0.1, d - 0.08], [0, 0.05, 0], DARK],
    [[w, 0.22, 0.04], [0, h - 0.11, front - 0.01], TRIM],
    [[0.62, 1.12, 0.02], [-0.12, 1.1, front - 0.01], GLASS],
    [[0.18, 0.5, 0.03], [0.33, 1.25, front - 0.01], PALE],
    [[0.1, 0.12, 0.02], [0.33, 1.38, front - 0.03], DARK],
    [[0.6, 0.18, 0.02], [-0.12, 0.34, front - 0.01], DARK],
  ];
  for (let shelf = 0; shelf < 4; shelf++) {
    const y = 0.66 + shelf * 0.27;
    list.push([[0.62, 0.015, 0.02], [-0.12, y, front - 0.025], PALE]);
    for (let i = 0; i < 4; i++)
      list.push([
        [0.09, 0.16, 0.012],
        [-0.34 + i * 0.147, y + 0.09, front - 0.022],
        GOODS[(i + shelf) % GOODS.length]!,
      ]);
  }
  return list;
}

export interface Machines {
  set(places: readonly { x: number; y: number; z: number; yaw: number }[]): void;
  dispose(): void;
}

export function createMachines(scene: Scene): Machines {
  let whole: VertexData | null = null;
  for (const [[width, height, depth], [x, y, z], colour] of boxes()) {
    const part = CreateBox('vending/part', { width, height, depth }, scene);
    const data = VertexData.ExtractFromMesh(part, true, true);
    part.dispose();
    data.uvs = null;
    const count = data.positions!.length / 3;
    data.colors = Array.from({ length: count }, () => [...colour, 1]).flat();
    data.transform(Matrix.Translation(x, y, z));
    if (whole) whole.merge(data, true);
    else whole = data;
  }
  const mesh = new Mesh('vending', scene);
  whole!.applyToMesh(mesh);
  const material = new StandardMaterial('vending', scene);
  material.emissiveColor = new Color3(0.18, 0.18, 0.18);
  material.specularColor = Color3.Black();
  mesh.material = material;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.setEnabled(false);
  const one = Vector3.One();
  return {
    set(places) {
      mesh.setEnabled(places.length > 0);
      if (!places.length) return;
      const matrices = new Float32Array(places.length * 16);
      places.forEach(({ x, y, z, yaw }, i) =>
        Matrix.Compose(
          one,
          Quaternion.RotationYawPitchRoll(yaw, 0, 0),
          new Vector3(x, y, z),
        ).copyToArray(matrices, i * 16),
      );
      mesh.thinInstanceSetBuffer('matrix', matrices, 16);
    },
    dispose() {
      mesh.dispose();
      material.dispose();
    },
  };
}
