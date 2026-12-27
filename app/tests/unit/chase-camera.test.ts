import { expect, test } from 'bun:test';
import type { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { createRoadTilt } from '../../src/drive/road-tilt';
import { shelterInView } from '../../src/drive/shelter-view';
import { createChaseCamera } from '../../src/drive/chase-camera';

// The car looks to -z, so the camera is at +z. Everything beyond `wallZ` is a house.
const setup = (wall: { z: number }) => {
  const camera = { position: new Vector3(), setTarget: () => {} } as unknown as TargetCamera;
  const chase = createChaseCamera(
    () => 0,
    (_x, z, radius) => z + radius > wall.z,
  );
  chase.cycle();
  chase.cycle();
  expect(chase.view).toBe('wide');
  const frame = (): number => {
    chase.apply(camera, 1 / 60, 0, 0, 0, 0, 0);
    return camera.position.z;
  };
  return { frame, camera };
};

test('on an open road the wide camera keeps its distance', () => {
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

test('road speed raises the view smoothly and stopping settles it back', () => {
  const camera = { position: new Vector3(), setTarget: () => {} } as unknown as TargetCamera;
  const chase = createChaseCamera(() => 0);
  const frame = (speed: number) => {
    chase.apply(camera, 1 / 60, 0, 0, 0, 0, 0, speed);
    return camera.position.y;
  };
  const still = frame(0);
  const first = frame(30);
  expect(first).toBeGreaterThan(still);
  expect(frame(30)).toBeGreaterThan(first);
  for (let i = 0; i < 60; i++) frame(0);
  expect(frame(0)).toBeCloseTo(still, 3);
});

test('orbit circles the car without moving through it, and returns to a wide chase', () => {
  const pos = new Vector3();
  let aspect = 1.6;
  const camera = {
    position: pos,
    fov: (70 * Math.PI) / 180,
    getEngine: () => ({ getAspectRatio: () => aspect }),
    setTarget: () => {},
  } as unknown as TargetCamera;
  const chase = createChaseCamera(() => 0);
  const frame = () => chase.apply(camera, 1 / 60, 0, 0, 0, 0, 0);
  const settle = () => {
    for (let i = 0; i < 120; i++) frame();
  };
  expect(chase.view).toBe('close');
  frame();
  expect(pos.z).toBeLessThan(7);
  const close = pos.z;
  chase.cycle();
  expect(chase.view).toBe('orbit');
  settle();
  const radius = Math.hypot(pos.x, pos.z);
  expect(radius).toBeLessThan(close);
  expect(pos.x).toBeLessThan(-2);
  chase.look(260, -1000);
  for (let i = 0; i < 90; i++) {
    frame();
    expect(Math.hypot(pos.x, pos.z)).toBeCloseTo(radius, 3);
  }
  expect(pos.z).toBeLessThan(-4);
  expect(pos.y).toBeGreaterThan(0.4);
  aspect = 0.46;
  settle();
  expect(Math.hypot(pos.x, pos.z)).toBeGreaterThan(8);
  chase.cycle();
  settle();
  expect(pos.z).toBeCloseTo(9.2, 2);
  chase.cycle();
  settle();
  expect(pos.z).toBeCloseTo(close, 2);
  chase.fit({ length: 10, height: 3.2 });
  chase.reset();
  frame();
  expect(pos.z).toBeGreaterThan(close + 2);
  expect(pos.y).toBeGreaterThan(4);
});

test('orbit clears a shelter only when it crosses the sightline', () => {
  const stop = { x: 579.8, z: 358.2, yaw: -0.481 },
    car = { x: 577.15, z: 360.1 };
  expect(shelterInView(stop, car, { x: 581.01, z: 362.69 })).toBe(true);
  expect(shelterInView(stop, car, { x: 572, z: 361 })).toBe(false);
  expect(shelterInView(stop, car, { x: 578, z: 360.5 })).toBe(false);
});

test('the displayed wheels follow grade and crossfall with cached stationary samples', () => {
  let samples = 0;
  const tilt = createRoadTilt((x, z) => {
    samples++;
    return x * 0.035 - z * 0.07;
  });
  for (let i = 0; i < 60; i++) tilt.update(0, 0, 0, 2.6, 1 / 60);
  expect(tilt.pitch).toBeCloseTo(Math.atan(-0.07), 4);
  expect(tilt.roll).toBeCloseTo(Math.atan(0.035), 4);
  expect(samples).toBeLessThanOrEqual(12);
  tilt.reset();
  expect(tilt.pitch).toBe(0);
  expect(tilt.roll).toBe(0);
  for (let i = 0; i < 60; i++) tilt.update(2, 1, Math.PI, 2.6, 1 / 60);
  expect(tilt.pitch).toBeCloseTo(Math.atan(0.07), 4);
  expect(tilt.roll).toBeCloseTo(Math.atan(-0.035), 4);
});

test('the car stays inside the view when a wall forces the camera over its roof', () => {
  let look = new Vector3();
  const camera = {
    position: new Vector3(),
    setTarget: (target: Vector3) => {
      look.copyFrom(target);
    },
  } as unknown as TargetCamera;
  const chase = createChaseCamera(
    () => 0,
    (_x, z, r) => z + r >= 2.55,
  );
  chase.apply(camera, 1 / 60, 0, 0, 0, 0, 0);
  const c = camera.position;
  const facing = look.subtract(c).normalize();
  const car = new Vector3(0, 0.8, 0).subtract(c).normalize();
  expect(Math.acos(Vector3.Dot(facing, car))).toBeLessThan(0.2);
});

test('the rear tyres of a full-size bus clear the bottom controls at rest and at speed', () => {
  const position = new Vector3(),
    target = new Vector3();
  const fov = (70 * Math.PI) / 180;
  const camera = {
    position,
    fov,
    setTarget: (p: Vector3) => target.copyFrom(p),
  } as unknown as TargetCamera;
  for (const { length, height } of [
    { length: 7.515, height: 2.52 },
    { length: 10.5, height: 3.05 },
    { length: 11.2, height: 3.25 },
  ]) {
    const chase = createChaseCamera(() => 0);
    chase.fit({ length, height });
    for (const view of ['close', 'wide'] as const) {
      chase.restore({ view, orbit: 0, height: 1.55 });
      for (const speed of [0, 23]) {
        chase.reset();
        chase.apply(camera, 1 / 60, 0, 0, 0, 0, 0, speed);
        const down = Math.atan2(position.y - target.y, position.z - target.z);
        const rear = Math.atan2(position.y, position.z - length / 2);
        const bottom = 0.5 + (0.5 * Math.tan(rear - down)) / Math.tan(fov / 2);
        expect(bottom).toBeLessThan(0.87);
      }
    }
  }
});

test('portrait pedal clearance keeps cars and buses above the controls without changing the lens', () => {
  const position = new Vector3();
  const target = new Vector3();
  const fov = (70 * Math.PI) / 180;
  const camera = {
    position,
    fov,
    setTarget: (p: Vector3) => target.copyFrom(p),
  } as unknown as TargetCamera;
  for (const size of [
    { length: 4.67, height: 1.46 },
    { length: 7.515, height: 2.52 },
    { length: 11.2, height: 3.25 },
  ]) {
    const chase = createChaseCamera(() => 0);
    let reserved = 0;
    chase.fit(size, undefined, () => reserved);
    for (const view of ['close', 'wide'] as const) {
      chase.restore({ view, orbit: 0, height: 1.55 });
      for (const inset of [0.19, 0.22, 0.25, 0.28]) {
        reserved = inset;
        for (const speed of [0, 23]) {
          chase.reset();
          chase.apply(camera, 1 / 60, 0, 0, 0, 0, 0, speed);
          const down = Math.atan2(position.y - target.y, position.z - target.z);
          const rear = Math.atan2(position.y, position.z - size.length / 2);
          const bottom = 0.5 + (0.5 * Math.tan(rear - down)) / Math.tan(fov / 2);
          expect(bottom).toBeLessThan(1 - inset);
          expect(camera.fov).toBe(fov);
        }
      }
    }
  }
});
