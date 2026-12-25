// The bicycle and the scooter of the Humans repository (public/people/rides) as vertex-coloured
// meshes: one per part for the ridden one, one per kind with thin instances for those that wait.
// Local forward is −z, y = 0 on the ground.
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { RideKind } from '../drive/ride-spots';
import { publicUrl } from './public-url';

const PARTS = ['body', 'steer', 'wheel_f', 'wheel_r', 'crank', 'pedal_l', 'pedal_r'] as const;
type Part = (typeof PARTS)[number];
const PARENT: Partial<Record<Part, Part>> = {
  wheel_f: 'steer',
  pedal_l: 'crank',
  pedal_r: 'crank',
};
const WHEEL_M: Record<RideKind, number> = { bicycle: 0.335, scooter: 0.112 };
/** One turn of the crank, m of road (the `bike_ride` clip). */
export const METRES_PER_TURN = 4.4;

interface PartData {
  data: VertexData;
  pivot: Vector3;
}
export type RideShape = Partial<Record<Part, PartData>>;

const loaded = new WeakMap<Scene, Map<RideKind, Promise<RideShape>>>();
const materials = new WeakMap<Scene, StandardMaterial>();

function material(scene: Scene): StandardMaterial {
  let made = materials.get(scene);
  if (!made) {
    made = new StandardMaterial('ride/paint', scene);
    made.diffuseColor = Color3.White();
    made.specularColor = new Color3(0.12, 0.12, 0.12);
    made.backFaceCulling = false;
    materials.set(scene, made);
  }
  return made;
}

async function read(scene: Scene, kind: RideKind): Promise<RideShape> {
  const url = publicUrl(`/people/rides/${kind}.glb`);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${kind}.glb: HTTP ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const container = await LoadAssetContainerAsync(bytes, scene, {
    pluginExtension: '.glb',
    name: url,
  });
  const nodes = [...container.transformNodes, ...container.meshes] as TransformNode[];
  for (const node of nodes) node.computeWorldMatrix(true);
  const named = (name: string): TransformNode | undefined => nodes.find(n => n.name === name);
  const front = named('wheel_f')!.getAbsolutePosition();
  const back = named('wheel_r')!.getAbsolutePosition();
  // Turned so that the front wheel is towards −z.
  const turn = Matrix.RotationY(front.z > back.z ? Math.PI : 0);
  const shape: RideShape = {};
  for (const part of PARTS) {
    const node = named(part);
    if (!node) continue;
    const pivot = Vector3.TransformCoordinates(node.getAbsolutePosition(), turn);
    const own =
      node instanceof Mesh && node.getTotalVertices() ? [node] : node.getChildMeshes(true);
    let merged: VertexData | null = null;
    for (const mesh of own as Mesh[]) {
      // A child that is a part of its own (wheel on the bars) is taken at its own turn.
      if (!mesh.getTotalVertices() || (mesh !== node && PARTS.includes(mesh.name as Part)))
        continue;
      const data = VertexData.ExtractFromMesh(mesh, true, true);
      data.uvs = null;
      const paint = (mesh.material as unknown as { albedoColor?: Color3 } | null)?.albedoColor;
      const colour = (paint ?? Color3.Gray()).toGammaSpace();
      const count = data.positions!.length / 3;
      data.colors = Array.from({ length: count }, () => [colour.r, colour.g, colour.b, 1]).flat();
      data.transform(mesh.getWorldMatrix().multiply(turn));
      data.transform(Matrix.Translation(-pivot.x, -pivot.y, -pivot.z));
      if (merged) merged.merge(data, true);
      else merged = data;
    }
    if (merged) shape[part] = { data: merged, pivot };
  }
  container.dispose();
  return shape;
}

export function loadRideShape(scene: Scene, kind: RideKind): Promise<RideShape> {
  let kinds = loaded.get(scene);
  if (!kinds) loaded.set(scene, (kinds = new Map()));
  let pending = kinds.get(kind);
  if (!pending) {
    kinds.set(kind, (pending = read(scene, kind)));
    pending.catch(() => kinds.delete(kind));
  }
  return pending;
}

const meshOf = (scene: Scene, name: string, data: VertexData): Mesh => {
  const mesh = new Mesh(name, scene);
  data.applyToMesh(mesh);
  mesh.material = material(scene);
  mesh.isPickable = false;
  return mesh;
};

export interface RidePose {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

/** All that wait, one draw call. */
export function createParkedRides(scene: Scene, kind: RideKind, shape: RideShape) {
  let whole: VertexData | null = null;
  for (const part of PARTS) {
    const piece = shape[part];
    if (!piece) continue;
    const data = new VertexData();
    data.positions = Array.from(piece.data.positions!);
    data.normals = Array.from(piece.data.normals!);
    data.colors = Array.from(piece.data.colors!);
    data.indices = Array.from(piece.data.indices!);
    data.transform(Matrix.Translation(piece.pivot.x, piece.pivot.y, piece.pivot.z));
    if (whole) whole.merge(data, true);
    else whole = data;
  }
  const mesh = meshOf(scene, `ride/parked-${kind}`, whole!);
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.setEnabled(false);
  const one = Vector3.One();
  return {
    set(poses: readonly RidePose[]): void {
      mesh.setEnabled(poses.length > 0);
      if (!poses.length) return;
      const matrices = new Float32Array(poses.length * 16);
      poses.forEach(({ x, y, z, yaw }, i) => {
        Matrix.Compose(
          one,
          Quaternion.RotationYawPitchRoll(yaw, 0, 0),
          new Vector3(x, y, z),
        ).copyToArray(matrices, i * 16);
      });
      mesh.thinInstanceSetBuffer('matrix', matrices, 16);
    },
    setShown(on: boolean): void {
      mesh.setEnabled(on && mesh.thinInstanceCount > 0);
    },
    dispose: () => mesh.dispose(),
  };
}

export interface RideModel {
  readonly root: TransformNode;
  /** Turns wheels, bars and cranks: metres rolled, bars in rad to the right, crank turns. */
  turn(metres: number, steer: number, turns: number): void;
  dispose(): void;
}

export function createRideModel(scene: Scene, kind: RideKind, shape: RideShape): RideModel {
  const root = new TransformNode(`ride/${kind}`, scene);
  const nodes: Partial<Record<Part, Mesh>> = {};
  for (const part of PARTS) {
    const piece = shape[part];
    if (!piece) continue;
    const mesh = meshOf(scene, `ride/${kind}-${part}`, piece.data);
    const parent = PARENT[part];
    mesh.parent = parent ? nodes[parent]! : root;
    mesh.position.copyFrom(piece.pivot);
    if (parent) mesh.position.subtractInPlace(shape[parent]!.pivot);
    nodes[part] = mesh;
  }
  return {
    root,
    turn(metres, steer, turns) {
      const roll = -metres / WHEEL_M[kind];
      const crank = -turns * Math.PI * 2;
      if (nodes.steer) nodes.steer.rotation.y = -steer;
      if (nodes.wheel_f) nodes.wheel_f.rotation.x = roll;
      if (nodes.wheel_r) nodes.wheel_r.rotation.x = roll;
      if (nodes.crank) nodes.crank.rotation.x = crank;
      if (nodes.pedal_l) nodes.pedal_l.rotation.x = -crank;
      if (nodes.pedal_r) nodes.pedal_r.rotation.x = -crank;
    },
    dispose: () => root.dispose(),
  };
}
