// The rendered horizon stays level after a hit shake: Babylon caches the camera's up axis, so
// these tests build the view matrix on every frame, exactly as rendering does.
import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { type PlayerState } from '../../src/game/state';
import { createPlayerCamera, type PlayerCameraMode } from '../../src/camera/player-camera';

const FRAME_S = 1 / 60;
/** Same nudge the app gives on a road or rail hit is at least this strong. */
const JOLT_TRAUMA = 0.8;
const JOLT_KICK_RAD = 0.08;

const start: PlayerState = {
  x: 4,
  y: 3,
  z: -7,
  yaw: 0.8,
  pitch: 0,
  vy: 0,
  grounded: true,
  buttons: 0,
  lastSeq: 0,
};

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
});

function rig(mode: PlayerCameraMode) {
  let nowMs = 1000;
  const clock = spyOn(performance, 'now').mockImplementation(() => nowMs);
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const cam = createPlayerCamera(scene);
  cam.setMode(mode);
  cleanups.push(() => {
    cam.dispose();
    scene.dispose();
    engine.dispose();
    clock.mockRestore();
  });
  /** Renders `seconds` of frames and returns the last view matrix. */
  const run = (seconds: number, state: PlayerState = start) => {
    for (let i = 0; i < Math.round(seconds / FRAME_S); i++) {
      nowMs += FRAME_S * 1000;
      cam.update(state, state, 1, 0);
      cam.camera.getViewMatrix(true);
    }
    return cam.camera.getViewMatrix(true).m;
  };
  run(0.1);
  return { cam, run };
}

/** The camera's right axis lies in the ground plane and its up axis points up. */
function expectLevel(view: ReadonlyArray<number> | Float32Array): void {
  expect(view[4]).toBeCloseTo(0, 5);
  expect(view[5]).toBeGreaterThan(0.5);
}

describe('horizon after a hit shake', () => {
  test.each(['first', 'third', 'orbit'] as const)(
    '%s view is level after a car knockdown, also once the player turns',
    mode => {
      const r = rig(mode);
      r.cam.knockDown('car', { x: 0, z: 1 });
      r.cam.jolt(JOLT_TRAUMA, JOLT_KICK_RAD);
      expectLevel(r.run(3));
      for (const yaw of [2.4, -1.6]) expectLevel(r.run(0.2, { ...start, yaw }));
    },
  );

  test.each(['first', 'third', 'orbit'] as const)(
    '%s view is level after a train hit and the respawn elsewhere',
    mode => {
      const r = rig(mode);
      r.cam.knockDown('train');
      r.cam.jolt(JOLT_TRAUMA, JOLT_KICK_RAD);
      r.run(1);
      r.cam.standUp();
      expectLevel(r.run(0.2, { ...start, x: 40, z: 25, yaw: -2.2 }));
    },
  );

  test('the jolt still rolls the rendered view while it lasts', () => {
    const r = rig('third');
    r.cam.jolt(JOLT_TRAUMA, 0);
    let peak = 0;
    for (let i = 0; i < 12; i++) peak = Math.max(peak, Math.abs(r.run(FRAME_S)[4]!));
    expect(peak).toBeGreaterThan(0.002);
  });
});
