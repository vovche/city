// Builds the whole interior in code and hands back its two meshes. Loaded only when the player
// comes to the cathedral.
import '@babylonjs/core/Engines/Extensions/engine.dynamicTexture';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { ATLAS_SIZE } from './atlas';
import { add, createBuilder, scale, unit, type Builder, type Rgb } from './builder';
import { dome } from './dome';
import { floors } from './floor';
import { furnishings, type Lights } from './furnishings';
import { iconostasis } from './iconostasis';
import type { Vec } from './light';
import { createMaterials } from './materials';
import { paintPictures, type Pictures } from './pictures';
import { CENTRE, NAVE_V, NODE_YAW } from './plan';
import { shell } from './shell';

export interface Interior {
  meshes: AbstractMesh[];
  dispose(): void;
}

/** Flames and halos: crossed cards in the additive mesh; uv2.y makes them flicker. */
function lightCards(builder: Builder, pictures: Pictures): Lights {
  const cards = (at: Vec, width: number, height: number, color: Rgb, flicker: number): void => {
    for (const [du, dv] of [
      [1, 0],
      [0, 1],
    ] as const)
      builder.face(
        [at[0] - (du * width) / 2, at[1] - height / 2, at[2] - (dv * width) / 2],
        [du * width, 0, dv * width],
        [0, height, 0],
        { color, region: pictures.halo, glow: true, grain: flicker },
        4,
      );
  };
  return {
    flame(at, size) {
      const tip: Vec = [at[0], at[1] + 0.045 * size, at[2]];
      cards(tip, 0.07 * size, 0.16 * size, [1, 0.82, 0.45], 1);
      cards(tip, 0.3 * size, 0.3 * size, [0.45, 0.24, 0.08], 1);
    },
    glow(at, size, color) {
      cards(at, size, size, color, 0.3);
    },
  };
}

/** Sunlight hanging in the air under the windows that look south. */
function shafts(builder: Builder, pictures: Pictures): void {
  const fall = unit([-0.25, -0.8, -0.55]);
  const beam = (from: Vec, width: number, length: number, strength: number): void => {
    const side = scale(unit([0.9, 0, -0.42]), width);
    const down = scale(fall, length);
    const o = add(add(from, down), scale(side, -0.5));
    builder.face(
      o,
      side,
      scale(down, -1),
      {
        color: [strength, strength * 0.93, strength * 0.76],
        region: pictures.shaft,
        glow: true,
      },
      30,
    );
  };
  beam([1.9, 23.6, 2.8], 1.3, 17, 0.1);
  beam([-0.4, 23.6, 3.4], 1.3, 19, 0.08);
  beam([2.9, 23.2, 0.6], 1.2, 15, 0.07);
  for (const u of [-5.4, 5.4]) beam([u, 9, NAVE_V - 0.8], 1.3, 9, 0.09);
}

export async function buildInterior(
  scene: Scene,
  floorY: number,
  small: boolean,
): Promise<Interior> {
  // Each pause lets the loading screen draw.
  const breathe = (): Promise<void> => new Promise(done => setTimeout(done, 0));
  const pixels = small ? ATLAS_SIZE / 2 : ATLAS_SIZE;
  const texture = new DynamicTexture('cathedral-atlas', pixels, scene, true);
  const pictures = paintPictures(texture.getContext() as CanvasRenderingContext2D, pixels);
  texture.update(true);
  texture.anisotropicFilteringLevel = 8;
  await breathe();
  const surface = createBuilder(pictures.white);
  const light = createBuilder(pictures.white);
  for (const step of [
    () => shell(surface, pictures),
    () => floors(surface, pictures),
    () => dome(surface, pictures),
    () => iconostasis(surface, pictures),
    () => furnishings(surface, pictures, lightCards(light, pictures)),
    () => shafts(light, pictures),
  ]) {
    step();
    await breathe();
  }
  const materials = createMaterials(scene, texture);
  const root = new TransformNode('cathedral-interior', scene);
  root.position.set(CENTRE.x, floorY, CENTRE.z);
  root.rotation.y = NODE_YAW;
  const meshes = [
    surface.toMesh('cathedral-surfaces', scene),
    light.toMesh('cathedral-lights', scene),
  ];
  meshes[0]!.material = materials.surface;
  meshes[1]!.material = materials.light;
  for (const mesh of meshes) {
    mesh.parent = root;
    mesh.isPickable = false;
    mesh.alwaysSelectAsActiveMesh = false;
  }
  root.computeWorldMatrix(true);
  const toLocal = Matrix.Invert(root.getWorldMatrix());
  const observer = scene.onBeforeRenderObservable.add(() => {
    const eye = scene.activeCamera?.globalPosition;
    if (eye) materials.update(Vector3.TransformCoordinates(eye, toLocal), performance.now() / 1000);
  });
  await Promise.all(
    meshes.map(mesh => mesh.material!.forceCompilationAsync(mesh).catch(() => undefined)),
  );
  return {
    meshes,
    dispose() {
      scene.onBeforeRenderObservable.remove(observer);
      for (const mesh of meshes) mesh.dispose();
      root.dispose();
      materials.dispose();
      texture.dispose();
    },
  };
}
