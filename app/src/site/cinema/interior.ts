// Builds the cinema in code: the front rooms, the hall with its own dimmable material, the screen
// and the people. Loaded only when the player comes near.
import '@babylonjs/core/Engines/Extensions/engine.dynamicTexture';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { createMaterials, type Materials } from '../cathedral/materials';
import type { Interior } from '../indoor/site';
import { createBodyLight } from '../police/body-light';
import { createPen, type Pen } from '../police/draw';
import { beam, frontFurniture, hallFurniture } from './furniture';
import { lightAt } from './light';
import { createPeople } from './people';
import { loadStill, paintPictures } from './pictures';
import { MESH_YAW, ORIGIN } from './plan';
import { createScreen, type ScreenFrame, type ScreenSound } from './screen';
import { frontShell, hallShell } from './shell';

const ATLAS_PX = 2048;
const MAX_STEP_S = 0.1;
/** Light of the hall while the film is on, and the fade, per second. */
const DARK = 0.35;
const FADE_PER_S = 0.6;

export interface CinemaHost {
  sound: ScreenSound;
  /** What the screen should do this frame. */
  view(): ScreenFrame;
}

export async function buildInterior(
  scene: Scene,
  groundY: number,
  small: boolean,
  host: CinemaHost,
): Promise<Interior> {
  const pixels = small ? ATLAS_PX / 2 : ATLAS_PX;
  const still = await loadStill();
  const texture = new DynamicTexture('cinema-atlas', pixels, scene, true);
  const pictures = paintPictures(texture.getContext() as CanvasRenderingContext2D, pixels, still);
  texture.update(true);
  texture.anisotropicFilteringLevel = 8;
  const root = new TransformNode('cinema-interior', scene);
  root.position.set(ORIGIN.x, groundY, ORIGIN.z);
  root.rotation.y = MESH_YAW;
  const front = createMaterials(scene, texture);
  const hall = createMaterials(scene, texture);
  const part = (name: string, materials: Materials, draw: (pen: Pen) => void, light = false) => {
    const pen = createPen(pictures.white, lightAt);
    draw(pen);
    const mesh = pen.builder.toMesh(name, scene);
    mesh.material = light ? materials.light : materials.surface;
    mesh.parent = root;
    mesh.isPickable = false;
    return mesh;
  };
  const meshes = [
    part('cinema-front', front, pen => (frontShell(pen), frontFurniture(pen, pictures))),
    part('cinema-hall', hall, pen => (hallShell(pen), hallFurniture(pen, pictures))),
  ];
  const ray = part('cinema-beam', hall, pen => beam(pen, pictures), true);
  const screen = createScreen(scene, root, host.sound);
  const people = await createPeople(scene);
  const bodies = createBodyLight(scene, () => false);
  root.computeWorldMatrix(true);
  const toLocal = Matrix.Invert(root.getWorldMatrix());
  let dim = 1;
  const before = scene.onBeforeRenderObservable.add(() => {
    // Left the house: the bodies are the town's again.
    if (!meshes[0]!.isEnabled()) return bodies.restore();
    bodies.apply();
    const dt = Math.min(MAX_STEP_S, scene.getEngine().getDeltaTime() / 1000);
    people.frame(dt, groundY);
    const goal = screen.on() ? DARK : 1;
    dim += Math.sign(goal - dim) * Math.min(Math.abs(goal - dim), dt * FADE_PER_S);
    hall.surface.setFloat('dim', dim);
    ray.visibility = screen.on() ? 1 : 0;
    const eye = scene.activeCamera?.globalPosition;
    if (!eye) return;
    const local = Vector3.TransformCoordinates(eye, toLocal);
    front.update(local, 0);
    hall.update(local, 0);
  });
  // After the draw, so that the video sits on the matrices of this very frame.
  const after = scene.onAfterRenderObservable.add(() =>
    screen.frame(meshes[0]!.isEnabled() ? host.view() : { watching: false, covered: false }),
  );
  await Promise.all(
    meshes.map((mesh, i) =>
      (i ? hall : front).surface.forceCompilationAsync(mesh).catch(() => undefined),
    ),
  );
  return {
    meshes: [...meshes, ray, screen.mesh, ...people.meshes],
    dispose() {
      scene.onBeforeRenderObservable.remove(before);
      scene.onAfterRenderObservable.remove(after);
      bodies.restore();
      screen.dispose();
      people.dispose();
      for (const mesh of [...meshes, ray]) mesh.dispose();
      root.dispose();
      front.dispose();
      hall.dispose();
      texture.dispose();
    },
  };
}
