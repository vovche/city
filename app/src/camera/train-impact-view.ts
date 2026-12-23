// The outside shot of a train hit. The own view puts the eye inside the passing wagons, so while
// WASTED is up each frame is drawn from a fixed point above and beside the track. The camera is
// borrowed inside scene.render only: aim, streaming and traffic keep reading the own view.
import type { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';

/** Offsets from the hit: across the track, on along the train's travel, and up, m. */
const SIDE_M = 12,
  AHEAD_M = 10,
  UP_M = 9,
  /** A narrow screen sees less of the train: step back by this factor. */
  PORTRAIT_SCALE = 1.35,
  /** Middle of the wagon side above the hit, m. */
  TRAIN_MIDDLE_M = 1.8,
  /** Screen height, -1..1, of that point: above the central banner. */
  SUBJECT_NDC = 0.42;

export interface TrainImpactView {
  /** `direction` is the train's unit horizontal travel; the side is that of the current view. */
  start(hit: { x: number; y: number; z: number }, direction: { x: number; z: number }): void;
  /** The next render shows the own view again. */
  stop(): void;
}

export function createTrainImpactView(camera: TargetCamera): TrainImpactView {
  let active = false;
  const hit = new Vector3();
  let aheadX = 0;
  let aheadZ = 0;
  let sideX = 0;
  let sideZ = 0;
  const position = new Vector3();
  const rotation = new Vector3();
  const aim = new Vector3();
  const scene = camera.getScene();
  let held: TransformNode[] = [];
  let borrowed = false;

  const borrow = (): void => {
    if (!active || scene.activeCamera !== camera) return;
    borrowed = true;
    position.copyFrom(camera.position);
    rotation.copyFrom(camera.rotation);
    // Hands and tools hang on the camera; they are not part of an outside shot.
    held = camera
      .getChildren()
      .filter((node): node is TransformNode => node instanceof TransformNode)
      .filter(node => node.isEnabled(false));
    for (const node of held) node.setEnabled(false);
    const scale = camera.getEngine().getAspectRatio(camera) < 1 ? PORTRAIT_SCALE : 1;
    const flat = Math.hypot(SIDE_M, AHEAD_M) * scale;
    const up = UP_M * scale;
    const pitch =
      Math.atan2(up - TRAIN_MIDDLE_M, flat) + Math.atan(SUBJECT_NDC * Math.tan(camera.fov / 2));
    camera.position.set(
      hit.x + (sideX * SIDE_M + aheadX * AHEAD_M) * scale,
      hit.y + up,
      hit.z + (sideZ * SIDE_M + aheadZ * AHEAD_M) * scale,
    );
    aim.set(hit.x, camera.position.y - flat * Math.tan(pitch), hit.z);
    camera.setTarget(aim);
  };
  const giveBack = (): void => {
    if (!borrowed) return;
    borrowed = false;
    camera.position.copyFrom(position);
    camera.rotation.copyFrom(rotation);
    for (const node of held) node.setEnabled(true);
    // Refreshes globalPosition, which the next frame's updates read.
    camera.getViewMatrix(true);
  };
  // First, so that culling done before the draw already sees the shot.
  scene.onBeforeRenderObservable.add(borrow, undefined, true);
  scene.onAfterRenderObservable.add(giveBack);

  return {
    start(at, direction) {
      active = true;
      hit.set(at.x, at.y, at.z);
      aheadX = direction.x;
      aheadZ = direction.z;
      const side =
        (camera.position.x - at.x) * -direction.z + (camera.position.z - at.z) * direction.x < 0
          ? -1
          : 1;
      sideX = -direction.z * side;
      sideZ = direction.x * side;
    },
    stop() {
      active = false;
    },
  };
}
