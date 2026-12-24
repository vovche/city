// What the traffic is told about cars without a driver, and which way it thinks the player looks.
import { expect, test } from 'bun:test';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { createChaseCamera } from '../../src/drive/chase-camera';
import { createStandingCars } from '../../src/traffic/standing-cars';
import type { RoadBody } from '../../src/traffic/traffic-bodies';
import { createTrafficPath, EXTRA_BODIES } from '../../src/traffic/traffic-path';
import { aimViewer, POOL_RADIUS_M, seesPoint } from '../../src/traffic/traffic-pool';

const leftAt = (x: number) => ({ x, z: 0, yaw: 0.5 });
const size = () => ({ length: 4, width: 1.7 });

test('shoved cars come first, then the left ones from the newest, all of them near the eye', () => {
  const add = createStandingCars(size);
  const shoved: RoadBody = { x: 5, z: 1, yaw: 1, length: 4.5, width: 1.8, vx: 3, vz: 0 };
  const seen: RoadBody[] = [];
  const list = [leftAt(1), leftAt(POOL_RADIUS_M + 10), leftAt(3)];
  const displaced = (visit: (car: RoadBody) => void): void => {
    visit(shoved);
    visit({ ...shoved, x: -POOL_RADIUS_M - 1 });
  };
  add({ x: 0, z: 0 }, displaced, list, body => seen.push({ ...body }));
  expect(seen.map(({ x }) => x)).toEqual([5, 3, 1]);
  expect(seen[0]!.vx).toBe(3);
  expect(seen[1]).toEqual({ x: 3, z: 0, yaw: 0.5, length: 4, width: 1.7 });
  seen.length = 0;
  add(null, undefined, list, body => seen.push({ ...body }));
  expect(seen).toHaveLength(3);
});

test('a driver stops for the newest left car though many stand elsewhere', () => {
  const heights = [
    [0, 0],
    [0, 0],
  ];
  const terrain = { x0: -5000, z0: -5000, cell: 10000, n: 1, heights };
  const street = [
    [0, 0],
    [600, 0],
  ];
  const path = createTrafficPath({ terrain, roads: [['residential', street]] }, 1);
  path.place(0, 0, 100);
  const car = path.cars[0]!;
  const viewer = { x: 100, z: 0 };
  const elsewhere = Array.from({ length: EXTRA_BODIES }, (_, i) => leftAt(1000 + i * 10));
  // Across the whole street: there is no way round it.
  const block = { x: 150, z: 0, yaw: 0 };
  const add = createStandingCars(() => ({ length: 14, width: 2 }));
  path.setParked(visit => add(viewer, undefined, [...elsewhere, block], visit));
  for (let i = 0; i < 12 * 60; i++) path.update(1 / 60, viewer);
  expect(car.x).toBeGreaterThan(110);
  expect(car.x).toBeLessThan(149);
  expect(car.currentSpeed).toBeLessThan(0.1);
});

test('behind the car the traffic knows the view; a camera looking down sees all round', () => {
  const scene = new Scene(new NullEngine());
  scene.useRightHandedSystem = true;
  const camera = new FreeCamera('eye', Vector3.Zero(), scene);
  const viewer = { x: 0, z: 0, hx: 0, hz: 0 };
  createChaseCamera(() => 0).apply(camera, 1 / 60, 0, 0, 0, 0, 0);
  camera.computeWorldMatrix();
  aimViewer(viewer, camera.position, camera.getWorldMatrix().m);
  expect([viewer.hx, viewer.hz].map(Math.round)).toEqual([0, -1].map(value => value + 0));
  expect(seesPoint(viewer, 0, -100)).toBe(true);
  expect(seesPoint(viewer, 0, 100)).toBe(false);
  // From a roof, 35° down: the lower edge of the picture shows the street behind the camera.
  camera.position.set(0, 70, 0);
  camera.setTarget(new Vector3(0, 0, -100));
  camera.computeWorldMatrix();
  aimViewer(viewer, camera.position, camera.getWorldMatrix().m);
  expect(seesPoint(viewer, 0, 100)).toBe(true);
  scene.dispose();
});
