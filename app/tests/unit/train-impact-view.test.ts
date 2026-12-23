// The outside WASTED shot: real train sweeps seen around the banner, own view untouched after.
import { describe, expect, test } from 'bun:test';
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import { createTrainImpactView } from '../../src/camera/train-impact-view';

/** Half height of the WASTED banner in normalised screen units, landscape and portrait. */
const BANNER_NDC = 0.25;
const FRAME_S = 1 / 60;
const TRAIN_MPS = 14;

function rig(width: number, height: number) {
  const engine = new NullEngine({
    renderWidth: width,
    renderHeight: height,
    textureSize: 512,
    deterministicLockstep: false,
    lockstepMaxSteps: 1,
  });
  const scene = new Scene(engine);
  const camera = new UniversalCamera('player', new Vector3(5, 1.5, 7), scene);
  camera.fov = (70 * Math.PI) / 180;
  camera.setTarget(new Vector3(5, 1.2, 8));
  const tool = new TransformNode('tool', scene);
  tool.parent = camera;
  const view = createTrainImpactView(camera);
  /** Renders one real frame and calls `look` while it is being drawn. */
  const frame = (look: () => void): void => {
    const observer = scene.onBeforeRenderObservable.add(look);
    scene.render();
    observer.remove();
  };
  return { engine, scene, camera, tool, view, frame };
}

/** Screen points of the wagon bodies `travelled` metres after the locomotive reached the hit. */
function onScreen(
  camera: UniversalCamera,
  hit: Vector3,
  dir: { x: number; z: number },
  travelled: number,
): Vector3[] {
  const transform = camera.getViewMatrix(true).multiply(camera.getProjectionMatrix(true));
  const points: Vector3[] = [];
  for (let back = 0; back <= 92; back++)
    for (const side of [-1.58, 1.58])
      for (let up = 0.5; up <= 3.6; up += 0.5) {
        const along = travelled - back;
        const world = new Vector3(
          hit.x + dir.x * along - dir.z * side,
          hit.y + up,
          hit.z + dir.z * along + dir.x * side,
        );
        if (Vector3.TransformCoordinates(world, camera.getViewMatrix()).z <= camera.minZ) continue;
        const p = Vector3.TransformCoordinates(world, transform as Matrix);
        if (Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1) points.push(p);
      }
  return points;
}

describe('train impact view', () => {
  const hit = new Vector3(100, 24, -40);
  for (const [name, width, height] of [
    ['landscape', 1280, 800],
    ['portrait', 390, 844],
  ] as const)
    for (const dir of [
      { x: 0.6, z: 0.8 },
      { x: -1, z: 0 },
    ])
      test(`${name}, heading ${dir.x}/${dir.z}: outside the train and framed past the banner`, () => {
        const { engine, camera, view, frame } = rig(width, height);
        view.start(hit, dir);
        let shot: Vector3 | null = null;
        for (let second = 0; second <= 3; second++) {
          frame(() => {
            const away = camera.position.subtract(hit);
            // Well off the near and a neighbouring track, above wagons and crossing masts.
            expect(Math.abs(away.z * dir.x - away.x * dir.z)).toBeGreaterThan(10);
            expect(away.y).toBeGreaterThan(7);
            shot ??= camera.position.clone();
            expect(camera.position.equals(shot)).toBe(true);
            const seen = onScreen(camera, hit, dir, second * TRAIN_MPS + FRAME_S);
            expect(seen.filter(p => p.y > BANNER_NDC).length).toBeGreaterThan(20);
          });
        }
        engine.dispose();
      });

  test('takes the side the player was already looking from', () => {
    const sides = [-3, 3].map(offset => {
      const { engine, camera, view, frame } = rig(1280, 800);
      camera.position.set(offset, 1.5, -2);
      view.start(Vector3.Zero(), { x: 0, z: 1 });
      let x = 0;
      frame(() => (x = camera.position.x));
      engine.dispose();
      return Math.sign(x);
    });
    expect(sides).toEqual([-1, 1]);
  });

  test('only the drawn frame changes; stop returns the plain own view', () => {
    const { engine, camera, tool, view, frame } = rig(1280, 800);
    const own = () => [
      ...camera.position.asArray(),
      ...camera.rotation.asArray(),
      ...camera.globalPosition.asArray(),
      tool.isEnabled(false),
    ];
    camera.getViewMatrix(true);
    const before = own();
    view.start(hit, { x: 0, z: 1 });
    frame(() => {
      expect(camera.position.y).toBeGreaterThan(hit.y);
      expect(tool.isEnabled(false)).toBe(false);
    });
    expect(own()).toEqual(before);
    view.stop();
    frame(() => expect(own()).toEqual(before));
    engine.dispose();
  });
});
