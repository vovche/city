import { expect, test } from 'bun:test';
import type { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { createChaseCamera } from '../../src/drive/chase-camera';

// The car looks to -z, so the camera is at +z. Everything beyond `wallZ` is a house.
const setup = (wall: { z: number }) => {
  const camera = { position: new Vector3(), setTarget: () => {} } as unknown as TargetCamera;
  const chase = createChaseCamera(
    () => 0,
    (_x, z, radius) => z + radius > wall.z,
  );
  const frame = (): number => {
    chase.apply(camera, 1 / 60, 0, 0, 0, 0, 0);
    return camera.position.z;
  };
  return { frame, camera };
};

test('on an open road the camera keeps its distance', () => {
  const { frame } = setup({ z: 1000 });
  expect(frame()).toBeCloseTo(9.2);
  expect(frame()).toBeCloseTo(9.2);
});

test('a house behind the car stops the camera in front of its wall, at the same height', () => {
  const { frame, camera } = setup({ z: 4 });
  expect(frame()).toBeLessThan(4);
  expect(camera.position.z).toBeGreaterThan(2);
  expect(camera.position.y).toBeCloseTo(3.5);
});

test('the camera comes in at once and goes back smoothly', () => {
  const wall = { z: 1000 };
  const { frame } = setup(wall);
  frame();
  wall.z = 4;
  const near = frame();
  expect(near).toBeLessThan(4);
  wall.z = 1000;
  const next = frame();
  expect(next).toBeGreaterThan(near);
  expect(next).toBeLessThan(near + 0.5);
  for (let i = 0; i < 120; i++) frame();
  expect(frame()).toBeCloseTo(9.2);
});
