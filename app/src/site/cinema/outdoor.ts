// The street side of «Кнєжа»: the glass door in the town's model and two billboards with the
// announcement of the show. The name board is the town's own.
import '@babylonjs/core/Engines/Extensions/engine.dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { boxFromPose, type GroundBox } from '../../drive/city-collision';
import { announcement, loadStill, sign } from './pictures';
import { DOOR_HALF_M, DOOR_U, MESH_YAW, ORIGIN, toWorld, yawOf } from './plan';

/** Beside the way to the door, facing the street: plan u, v. */
export const BILLBOARDS = [
  { u: 10, v: -7 },
  { u: 27, v: -7 },
];
const BOARD = { width: 3.4, height: 2.34, bottom: 1.1 };
const PX_PER_M = 260;

export function outdoorSolids(): GroundBox[] {
  return BILLBOARDS.map(({ u, v }) => {
    const at = toWorld(u, v);
    return boxFromPose(at.x, at.z, yawOf(1, 0), BOARD.width / 2, 0.12);
  });
}

export function createOutdoor(
  scene: Scene,
  groundAt: (x: number, z: number) => number,
  groundY: number,
) {
  const materials: StandardMaterial[] = [];
  const textures: DynamicTexture[] = [];
  const meshes: Mesh[] = [];
  let gone = false;
  const root = new TransformNode('cinema-front-street', scene);
  root.position.set(ORIGIN.x, groundY, ORIGIN.z);
  root.rotation.y = MESH_YAW;
  const paint = (r: number, g: number, b: number): StandardMaterial => {
    const material = new StandardMaterial(`cinema-front-${materials.length}`, scene);
    material.diffuseColor = new Color3(r, g, b);
    material.emissiveColor = new Color3(r * 0.15, g * 0.15, b * 0.15);
    material.specularColor = Color3.Black();
    materials.push(material);
    return material;
  };
  const keep = (mesh: Mesh, material: StandardMaterial): Mesh => {
    mesh.material = material;
    mesh.parent = root;
    mesh.isPickable = false;
    meshes.push(mesh);
    return mesh;
  };
  /** A picture that reads from the street. */
  const card = (
    u: number,
    y: number,
    v: number,
    width: number,
    height: number,
  ): ((draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) => void) => {
    const size = { width: Math.round(width * PX_PER_M), height: Math.round(height * PX_PER_M) };
    const texture = new DynamicTexture(`cinema-card-${textures.length}`, size, scene, true);
    textures.push(texture);
    const material = paint(1, 1, 1);
    material.diffuseTexture = texture;
    material.emissiveTexture = texture;
    material.emissiveColor = new Color3(0.4, 0.4, 0.4);
    material.backFaceCulling = false;
    keep(CreatePlane('cinema-card', { width, height }, scene), material).position.set(u, y, -v);
    return draw => {
      draw(texture.getContext() as CanvasRenderingContext2D, size.width, size.height);
      texture.update(true);
    };
  };
  const box = (
    u: number,
    y: number,
    v: number,
    width: number,
    height: number,
    depth: number,
    material: StandardMaterial,
  ): void => {
    keep(CreateBox('cinema-front', { width, height, depth }, scene), material).position.set(
      u,
      y,
      -v,
    );
  };

  const iron = paint(0.12, 0.13, 0.18);
  const brass = paint(0.75, 0.58, 0.22);
  // The door in the glazing: a frame and a sign over it.
  for (const u of [DOOR_U - DOOR_HALF_M, DOOR_U, DOOR_U + DOOR_HALF_M])
    box(u, 1.3, -0.08, 0.1, 2.6, 0.1, brass);
  box(DOOR_U, 2.65, -0.08, DOOR_HALF_M * 2 + 0.1, 0.1, 0.12, brass);
  card(DOOR_U, 3.05, -0.16, 2, 0.6)(sign('ВХІД'));
  const boards = BILLBOARDS.map(({ u, v }) => {
    const at = toWorld(u, v);
    const low = groundAt(at.x, at.z) - groundY;
    const middle = low + BOARD.bottom + BOARD.height / 2;
    for (const side of [-1, 1])
      box(u + side * (BOARD.width / 2 - 0.15), low + 0.6, v, 0.12, 1.4, 0.12, iron);
    box(u, middle, v, BOARD.width + 0.16, BOARD.height + 0.16, 0.08, iron);
    return card(u, middle, v - 0.05, BOARD.width, BOARD.height);
  });
  for (const draw of boards) draw(announcement(null));
  void loadStill().then(still => {
    if (still && !gone) for (const draw of boards) draw(announcement(still));
  });
  return {
    dispose() {
      gone = true;
      for (const mesh of meshes) mesh.dispose();
      for (const material of materials) material.dispose();
      for (const texture of textures) texture.dispose();
      root.dispose();
    },
  };
}
