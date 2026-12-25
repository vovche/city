// The front of the station in the town: a porch with the sign, the door, a fenced yard and two
// police cars. No emblems, only the word.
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
import type { PoliceCar } from '../../police/police-car-mesh';
import { DOOR_U, MESH_YAW, ORIGIN, toWorld, yawOf } from './plan';

/** Parked in the yard, nose to the street: plan u, v. */
export const PARKED = [
  { u: 0.4, v: -5.4 },
  { u: 3.6, v: -5.4 },
];
/** Fence stretches, as [u0, v0, u1, v1]; the gate is where the cars drive out. */
const FENCE: readonly (readonly [number, number, number, number])[] = [
  [-3, -0.3, -3, -9],
  [-3, -9, -1.5, -9],
  [5.5, -9, 7, -9],
  [13, -9, 21, -9],
  [21, -9, 21, -0.3],
];
const FENCE_M = 1.1;

/** What a car and a walker must not pass through; added to the town once. */
export function outdoorSolids(): GroundBox[] {
  const fence = FENCE.map(([u0, v0, u1, v1]) => {
    const middle = toWorld((u0 + u1) / 2, (v0 + v1) / 2);
    const yaw = yawOf(u1 - u0, v1 - v0);
    return boxFromPose(middle.x, middle.z, yaw, Math.hypot(u1 - u0, v1 - v0) / 2, 0.08);
  });
  const cars = PARKED.map(({ u, v }) => {
    const at = toWorld(u, v);
    return boxFromPose(at.x, at.z, yawOf(0, -1), 2.3, 0.95);
  });
  return [...fence, ...cars];
}

export interface OutdoorOptions {
  scene: Scene;
  groundAt(x: number, z: number): number;
  /** Null until the car models are there. */
  createCar(): PoliceCar | null;
  placeCar(car: PoliceCar, x: number, y: number, z: number, yaw: number): void;
}

export function createOutdoor(options: OutdoorOptions, groundY: number) {
  const { scene } = options;
  const materials: StandardMaterial[] = [];
  const textures: DynamicTexture[] = [];
  const meshes: Mesh[] = [];
  const paint = (r: number, g: number, b: number, glow = 0.12): StandardMaterial => {
    const material = new StandardMaterial(`police-front-${materials.length}`, scene);
    material.diffuseColor = new Color3(r, g, b);
    material.emissiveColor = new Color3(r * glow, g * glow, b * glow);
    material.specularColor = Color3.Black();
    materials.push(material);
    return material;
  };
  const root = new TransformNode('police-front', scene);
  root.position.set(ORIGIN.x, groundY, ORIGIN.z);
  root.rotation.y = MESH_YAW;
  const keep = (mesh: Mesh, material: StandardMaterial): Mesh => {
    mesh.material = material;
    mesh.parent = root;
    mesh.isPickable = false;
    meshes.push(mesh);
    return mesh;
  };
  /** By the plan's metres; `v` < 0 is the street. */
  const box = (
    u0: number,
    u1: number,
    y0: number,
    y1: number,
    v0: number,
    v1: number,
    material: StandardMaterial,
  ): void => {
    const size = { width: u1 - u0, height: y1 - y0, depth: v1 - v0 };
    keep(CreateBox('police-front', size, scene), material).position.set(
      (u0 + u1) / 2,
      (y0 + y1) / 2,
      -(v0 + v1) / 2,
    );
  };
  const card = (
    u: number,
    y: number,
    v: number,
    width: number,
    height: number,
    draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
    glow = 0.35,
  ): void => {
    const px = { width: Math.round(width * 160), height: Math.round(height * 160) };
    const texture = new DynamicTexture(`police-card-${textures.length}`, px, scene, true);
    draw(texture.getContext() as CanvasRenderingContext2D, px.width, px.height);
    texture.update(true);
    textures.push(texture);
    const material = paint(1, 1, 1, glow);
    material.diffuseTexture = texture;
    material.emissiveTexture = texture;
    material.backFaceCulling = false;
    const plane = keep(CreatePlane('police-card', { width, height }, scene), material);
    plane.position.set(u, y, -v);
    plane.rotation.y = 0;
  };
  const words =
    (text: string, size: number) => (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      ctx.fillStyle = '#16306e';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f4f6fa';
      ctx.font = `800 ${h * size}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, w / 2, h / 2, w * 0.9);
    };

  const blue = paint(0.1, 0.2, 0.5);
  const yellow = paint(0.85, 0.92, 0.25, 0.25);
  const stone = paint(0.55, 0.55, 0.53);
  const iron = paint(0.14, 0.18, 0.28);
  // Step, canopy on two posts, the sign on it and a blue lamp.
  box(DOOR_U - 1.8, DOOR_U + 1.8, -0.3, 0.12, -1.5, 0, stone);
  box(DOOR_U - 2.4, DOOR_U + 2.4, 2.75, 2.95, -1.6, 0, blue);
  box(DOOR_U - 2.42, DOOR_U + 2.42, 2.71, 2.75, -1.62, 0, yellow);
  for (const u of [DOOR_U - 2.2, DOOR_U + 2.2])
    box(u - 0.07, u + 0.07, 0, 2.75, -1.45, -1.31, iron);
  card(DOOR_U, 3.4, -1.55, 4.2, 0.85, words('ПОЛІЦІЯ', 0.75));
  box(DOOR_U - 2.15, DOOR_U + 2.15, 2.95, 3.85, -1.53, -1.45, blue);
  box(DOOR_U - 0.12, DOOR_U + 0.12, 3.85, 4.05, -1.55, -1.4, paint(0.2, 0.45, 1, 0.9));
  // The door: a dark frame with two glazed leaves.
  box(DOOR_U - 1, DOOR_U + 1, 0, 2.5, -0.14, 0.02, iron);
  card(
    DOOR_U,
    1.15,
    -0.15,
    1.6,
    2.3,
    (ctx, w, h) => {
      ctx.fillStyle = '#22386a';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#9fc4dc';
      for (const x of [0.08, 0.56]) ctx.fillRect(w * x, h * 0.08, w * 0.36, h * 0.52);
      ctx.fillStyle = '#d8d8d0';
      for (const x of [0.4, 0.55]) ctx.fillRect(w * x, h * 0.52, w * 0.05, h * 0.14);
      ctx.fillStyle = '#10182c';
      ctx.fillRect(w / 2 - 3, 0, 6, h);
    },
    0.15,
  );
  card(DOOR_U - 1.75, 1.75, -0.13, 1.1, 0.55, words('Відділення 24/7', 0.3));
  // A blue band along the front with the word on it once more.
  box(-2.5, 22, 3.0, 3.25, -0.1, 0.02, blue);
  card(16.5, 3.12, -0.12, 3, 0.25, words('ПОЛІЦІЯ · 102', 0.85));
  for (const [u0, v0, u1, v1] of FENCE) {
    const long = Math.hypot(u1 - u0, v1 - v0);
    const along = (s: number): [number, number] => [
      u0 + ((u1 - u0) * s) / long,
      v0 + ((v1 - v0) * s) / long,
    ];
    for (let s = 0; s <= long; s += 0.25) {
      const [u, v] = along(s);
      const post = s % 2 < 0.25;
      const half = post ? 0.04 : 0.015;
      const top = post ? FENCE_M + 0.1 : FENCE_M;
      const x = toWorld(u, v);
      const low = options.groundAt(x.x, x.z) - groundY;
      box(u - half, u + half, low, low + top, v - half, v + half, iron);
    }
    for (const y of [0.25, FENCE_M - 0.12])
      box(
        Math.min(u0, u1) - 0.02,
        Math.max(u0, u1) + 0.02,
        y,
        y + 0.05,
        Math.min(v0, v1) - 0.02,
        Math.max(v0, v1) + 0.02,
        iron,
      );
  }

  const cars: PoliceCar[] = [];
  const park = (): void => {
    for (const { u, v } of PARKED.slice(cars.length)) {
      const car = options.createCar();
      if (!car) return;
      const at = toWorld(u, v);
      options.placeCar(car, at.x, options.groundAt(at.x, at.z), at.z, yawOf(0, -1));
      cars.push(car);
    }
  };
  park();
  const observer = scene.onBeforeRenderObservable.add(() => {
    if (cars.length < PARKED.length) park();
  });
  return {
    dispose() {
      scene.onBeforeRenderObservable.remove(observer);
      for (const car of cars) car.dispose();
      for (const mesh of meshes) mesh.dispose();
      for (const material of materials) material.dispose();
      for (const texture of textures) texture.dispose();
      root.dispose();
    },
  };
}
