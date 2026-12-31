// Builds the planetarium in code: the corridor, the hall and the sky on its dome. Loaded only when
// the player comes near, built when they walk in.
import '@babylonjs/core/Engines/Extensions/engine.dynamicTexture';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { Direction } from '../../sky/astronomy';
import { createMaterials, type Materials } from '../cathedral/materials';
import type { Interior } from '../indoor/site';
import { createBodyLight } from '../police/body-light';
import { createPen, type Pen } from '../police/draw';
import { figuresAt, type Figure } from './figures';
import { paintPictures } from './pictures';
import { DOME, MESH_YAW, MIDDLE_V, ORIGIN, PLINTH_M, toWorld } from './plan';
import { corridor, hall, lightAt, windows } from './shell';
import type { Show } from './show';
import { createDomeSky } from './sky';

const ATLAS_PX = 2048;
const MAX_STEP_S = 0.1;
/** The hall's lights go down and up, share per second. */
const FADE_PER_S = 0.45;
/** What is left of them on walls and seats during the show. */
const DARK = 0.07;
/** The pointer works once the hall is this dark. */
const POINTER_BELOW = 0.35;
/** Daylight behind the windows at night, share. */
const NIGHT_GLASS = 0.12;
/** After dark the picture glows from half brightness up: white walls stay below that, share. */
const EVENING_WHITE = 0.6;
/** The view turns to a figure this long, s. */
const TURN_S = 0.9;

export interface PlanetariumHost {
  /** The moment whose sky the night of the game shows. */
  instant(): Date;
  night(): boolean;
  /** Dusk or night: the game's glow of bright things is on. */
  evening(): boolean;
  /** A panel of the game is open over the picture. */
  covered(): boolean;
  /** The show while the player sits, else null. */
  show(): Show | null;
  /** The figures of the sky that is on the dome now. */
  onFigures(figures: readonly Figure[], at: Date): void;
  /** Where the view should turn to, once. */
  takeTurn(): Direction | null;
  look(yaw: number, pitch: number): void;
}

/** Where a ray from inside meets the dome, as a direction from the dome's middle. */
function onDome(eye: Vector3, forward: Vector3): Direction {
  const along = Vector3.Dot(eye, forward);
  const t = -along + Math.sqrt(along ** 2 + DOME.radius ** 2 - eye.lengthSquared());
  const p = eye.add(forward.scale(t)).normalize();
  return [p.x, p.y, p.z];
}

const yawOfRay = ({ x, z }: Vector3): number => Math.atan2(-x, -z);
const pitchOfRay = (ray: Vector3): number => Math.asin(Math.min(1, Math.max(-1, ray.y)));
const shortest = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));

export async function buildInterior(
  scene: Scene,
  groundY: number,
  small: boolean,
  host: PlanetariumHost,
): Promise<Interior> {
  const floorY = groundY + PLINTH_M;
  const pixels = small ? ATLAS_PX / 2 : ATLAS_PX;
  const texture = new DynamicTexture('planetarium-atlas', pixels, scene, true);
  const pictures = paintPictures(texture.getContext() as CanvasRenderingContext2D, pixels);
  texture.update(true);
  texture.anisotropicFilteringLevel = 8;
  const root = new TransformNode('planetarium-interior', scene);
  root.position.set(ORIGIN.x, floorY, ORIGIN.z);
  root.rotation.y = MESH_YAW;
  const middle = toWorld(0, MIDDLE_V);
  const domeRoot = new TransformNode('planetarium-dome-root', scene);
  domeRoot.position.set(middle.x, floorY + DOME.height, middle.z);

  const part = (name: string, materials: Materials, draw: (pen: Pen) => void): AbstractMesh => {
    const pen = createPen(pictures.white, lightAt);
    draw(pen);
    const mesh = pen.builder.toMesh(name, scene);
    mesh.material = materials.surface;
    mesh.parent = root;
    mesh.isPickable = false;
    return mesh;
  };
  const front = createMaterials(scene, texture);
  const glass = createMaterials(scene, texture);
  const dimmed = createMaterials(scene, texture);
  const rooms = [
    part('planetarium-corridor', front, pen => corridor(pen, pictures)),
    part('planetarium-windows', glass, windows),
    part('planetarium-hall', dimmed, hall),
  ];
  let shownAt = host.instant();
  let figures = figuresAt(shownAt);
  let sky = createDomeSky(scene, domeRoot, shownAt, figures, small);
  host.onFigures(figures, shownAt);
  /** The same array all the time: the view inside reads it every frame. */
  const meshes: AbstractMesh[] = [...rooms, ...sky.meshes];
  /** Another season or another day has another sky. */
  const refresh = (): void => {
    const now = host.instant();
    if (now.getTime() === shownAt.getTime()) return;
    shownAt = now;
    figures = figuresAt(now);
    sky.dispose();
    sky = createDomeSky(scene, domeRoot, now, figures, small);
    meshes.splice(rooms.length, meshes.length, ...sky.meshes);
    host.onFigures(figures, now);
  };

  const bodies = createBodyLight(scene, () => false);
  root.computeWorldMatrix(true);
  const toLocal = Matrix.Invert(root.getWorldMatrix());
  let lights = 1;
  let turn: { to: Direction; yaw: number; pitch: number; s: number } | null = null;
  const observer = scene.onBeforeRenderObservable.add(() => {
    // Left the house: the bodies are the town's again.
    if (!rooms[0]!.isEnabled()) {
      lights = 1;
      turn = null;
      return bodies.restore();
    }
    bodies.apply();
    const show = host.show();
    if (!show) refresh();
    const dt = Math.min(MAX_STEP_S, scene.getEngine().getDeltaTime() / 1000);
    const goal = show ? 0 : 1;
    lights += Math.sign(goal - lights) * Math.min(Math.abs(goal - lights), dt * FADE_PER_S);
    dimmed.surface.setFloat('dim', DARK + (1 - DARK) * lights);
    const white = host.evening() ? EVENING_WHITE : 1;
    front.surface.setFloat('dim', white * (0.25 + 0.75 * lights));
    glass.surface.setFloat('dim', (host.night() ? NIGHT_GLASS : 1) * (0.1 + 0.9 * lights));
    const camera = scene.activeCamera;
    if (!camera) return;
    const world = camera.globalPosition;
    const local = Vector3.TransformCoordinates(world, toLocal);
    for (const materials of [front, glass, dimmed]) materials.update(local, 0);

    const eye = world.subtract(domeRoot.position);
    const forward = camera.getForwardRay().direction;
    const inside = eye.length() < DOME.radius;
    let pointer: Direction | null = null;
    if (show && inside && !host.covered()) {
      const to = host.takeTurn();
      if (to) turn = { to, yaw: yawOfRay(forward), pitch: pitchOfRay(forward), s: 0 };
      if (turn) {
        turn.s = Math.min(TURN_S, turn.s + dt);
        const share = turn.s / TURN_S;
        const eased = share * share * (3 - 2 * share);
        const ray = new Vector3(...turn.to).scale(DOME.radius).subtract(eye).normalize();
        host.look(
          turn.yaw + shortest(yawOfRay(ray) - turn.yaw) * eased,
          turn.pitch + (pitchOfRay(ray) - turn.pitch) * eased,
        );
        if (turn.s >= TURN_S) turn = null;
      }
      if (lights < POINTER_BELOW) {
        pointer = onDome(eye, forward);
        show.look(pointer, dt);
      }
    }
    sky.frame({
      lights,
      white,
      pointer,
      brightness: i => show?.brightness(i) ?? 0,
      named: i => show?.named(i) ?? false,
    });
  });
  sky.frame({ lights, white: 1, pointer: null, brightness: () => 0, named: () => false });
  await Promise.all([
    ...rooms.map((mesh, i) =>
      [front, glass, dimmed][i]!.surface.forceCompilationAsync(mesh).catch(() => undefined),
    ),
    sky.material.forceCompilationAsync(sky.dome).catch(() => undefined),
  ]);
  return {
    meshes,
    dispose() {
      scene.onBeforeRenderObservable.remove(observer);
      bodies.restore();
      sky.dispose();
      for (const mesh of rooms) mesh.dispose();
      root.dispose();
      domeRoot.dispose();
      for (const materials of [front, glass, dimmed]) materials.dispose();
      texture.dispose();
    },
  };
}
