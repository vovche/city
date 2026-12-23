import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';

// The car builds a HUD and a hint in the DOM; neither matters for collision.
mock.module('../../src/drive/drive-hud', () => ({
  createDriveHud: () => ({ update() {}, setActive() {}, dispose() {} }),
}));
const fakeElement = (): Record<string, unknown> => ({
  style: {},
  append() {},
  remove() {},
});
const globals = globalThis as Record<string, unknown>;
const realDocument = globals.document;

const { createDriveMode } = await import('../../src/drive/drive');
const { createCityCollision } = await import('../../src/drive/city-collision');
const { parseBuildingParts } = await import('../../src/drive/drive-parts');

const scenes: Scene[] = [];
const engines: NullEngine[] = [];
beforeEach(() => {
  globals.document = {
    createElement: fakeElement,
    body: { append() {} },
    addEventListener() {},
    removeEventListener() {},
  };
});
afterEach(() => {
  for (const scene of scenes) scene.dispose();
  for (const engine of engines) engine.dispose();
  scenes.length = 0;
  engines.length = 0;
  if (realDocument === undefined) delete globals.document;
  else globals.document = realDocument;
});

function sceneFor(): Scene {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  engines.push(engine);
  scenes.push(scene);
  return scene;
}

function surface(
  buildings: number[][],
  buildingParts?: number[][],
): {
  spawn: { x: number; z: number; yaw: number };
  terrain: { x0: number; z0: number; cell: number; n: number; heights: number[][] };
  buildings: number[][];
  buildingParts?: number[][];
} {
  return {
    spawn: { x: 0, z: 0, yaw: 0 },
    terrain: {
      x0: -1000,
      z0: -1000,
      cell: 2000,
      n: 1,
      heights: [
        [0, 0],
        [0, 0],
      ],
    },
    buildings,
    ...(buildingParts === undefined ? {} : { buildingParts }),
  };
}

function drive(
  input: ReturnType<typeof surface>,
  startX: number,
  startZ: number,
  yaw: number,
  seconds: number,
) {
  const car = createDriveMode(sceneFor(), input);
  car.setActive(true);
  car.place(startX, startZ, yaw);
  let minSpeed = Infinity;
  let maxSpeed = 0;
  for (let t = 0; t < seconds; t += 1 / 60) {
    car.update(1 / 60, 1, 0, false);
    const speed = car.pose().speed;
    maxSpeed = Math.max(maxSpeed, speed);
    if (t > 0.5) minSpeed = Math.min(minSpeed, speed);
  }
  return { car, minSpeed, maxSpeed };
}

const SCHOOL_7_ROW = [
  2278.35, -10.7, 2231.44, -21.31, 2217.37, 40.93, 2264.28, 51.53, 19.57, 29.97,
];
// Tight convex quads from the generator decomposition of OSM way 202371930.
const SCHOOL_7_PARTS = [
  [0, 2278.35, -10.7, 2275.3, 2.37, 2240.59, -4.63, 2231.44, -21.31],
  [0, 2238.69, 45.74, 2225.15, 8.05, 2237.16, 8.43, 2248.79, 41.58],
  [0, 2240.59, -4.63, 2237.16, 8.43, 2225.15, 8.05, 2231.44, -21.31],
];
// Shevchenka street heading south-west past school No. 7, through the old rectangle's phantom corner.
const CORNER_START = { x: 2233.9, z: 66.7, yaw: 0.2664 };

describe('building parts', () => {
  test('Shevchenka corner by school No. 7 is free with parts and blocked by the old rectangle', () => {
    const fixed = drive(
      surface([SCHOOL_7_ROW], SCHOOL_7_PARTS),
      CORNER_START.x,
      CORNER_START.z,
      CORNER_START.yaw,
      6,
    );
    const legacy = drive(
      surface([SCHOOL_7_ROW]),
      CORNER_START.x,
      CORNER_START.z,
      CORNER_START.yaw,
      6,
    );
    const pose = fixed.car.pose();
    const fx = -Math.sin(CORNER_START.yaw);
    const fz = -Math.cos(CORNER_START.yaw);
    const crossTrack = Math.abs((pose.x - CORNER_START.x) * fz - (pose.z - CORNER_START.z) * fx);
    expect(fixed.maxSpeed).toBeGreaterThan(15);
    expect(pose.z).toBeLessThan(30);
    expect(pose.speed).toBeGreaterThan(20);
    expect(crossTrack).toBeLessThan(0.1);
    // The old 47x64 m rectangle covers Shevchenka here: the car is stopped and shoved off its path.
    expect(legacy.car.pose().z).toBeGreaterThan(30);
    expect(legacy.car.pose().speed).toBeLessThan(4);
  });

  test('the L-shaped empty corner is free but the real walls still block', () => {
    const lRow = [0, 0, 10, 0, 10, 10, 0, 10, 0, 3];
    const lParts = [
      [0, 4, 4, 4, 10, 0, 10, 0, 0],
      [0, 10, 0, 10, 4, 4, 4, 0, 0],
    ];
    // Driving south at x = 8 enters the empty corner of the L and stops at the bottom arm (z = 4).
    const tight = drive(surface([lRow], lParts), 8, 12, 0, 4);
    const legacy = drive(surface([lRow]), 8, 12, 0, 4);
    expect(tight.car.pose().z).toBeGreaterThan(4 + 1.35 - 1e-3);
    expect(tight.car.pose().z).toBeLessThan(4 + 1.35 + 0.5);
    expect(legacy.car.pose().z).toBeGreaterThan(10 + 1.35 - 1e-3);
  });

  test('malformed building parts are ignored and the old rectangle is used', () => {
    const lRow = [0, 0, 10, 0, 10, 10, 0, 10, 0, 3];
    const broken = [
      [0, 0, 0, 5, 0],
      ['x', 0, 0, 1, 1, 1, 0, 0, 0],
    ] as unknown as number[][];
    const car = drive(surface([lRow], broken), 8, 12, 0, 4).car;
    expect(car.pose().z).toBeGreaterThan(10 + 1.35 - 1e-3);
  });

  test('parser accepts convex quads and degenerate triangle rows, rejects broken ones', () => {
    const parsed = parseBuildingParts([
      [3, 0, 0, 4, 0, 4, 4, 0, 4],
      [4, 0, 0, 4, 0, 0, 4, 0, 4], // triangle stored with repeated last corner
      [5, 0, 0, 4, 4, 0, 4, 4, 0], // bow-tie, not convex
      [6, 0, 0, Number.NaN, 0, 4, 4, 0, 4],
      [7, 0, 0, 4, 0],
      [-1, 0, 0, 4, 0, 4, 4, 0, 4],
    ]);
    expect([...parsed.keys()].sort()).toEqual([3, 4]);
    expect(parsed.get(3)?.length).toBe(1);
    expect(parsed.get(4)?.length).toBe(1);
  });

  test('city collision allows a walker through the school No. 7 concave corner and blocks at real walls', () => {
    const walkerRadius = 0.38;
    const withParts = createCityCollision(surface([SCHOOL_7_ROW], SCHOOL_7_PARTS));
    const legacy = createCityCollision(surface([SCHOOL_7_ROW]));
    expect(withParts.buildingCount()).toBe(1);
    // Empty concave corner inside the old bounding box: free with parts, blocked without.
    expect(withParts.isClear(2255, 25, walkerRadius)).toBe(true);
    expect(legacy.isClear(2255, 25, walkerRadius)).toBe(false);
    // Inside the real north wing of school No. 7: blocked and pushed out by parts.
    expect(withParts.isClear(2260, -10, walkerRadius)).toBe(false);
    const pushed = withParts.collideCircle(2260, -10, walkerRadius);
    expect(pushed.hit).toBe(true);
    expect(withParts.isClear(pushed.x, pushed.z, walkerRadius - 1e-4)).toBe(true);

    const lRow = [0, 0, 10, 0, 10, 10, 0, 10, 0, 3];
    const lParts = [
      [0, 4, 4, 4, 10, 0, 10, 0, 0],
      [0, 10, 0, 10, 4, 4, 4, 0, 0],
    ];
    const lWithParts = createCityCollision(surface([lRow], lParts));
    const lLegacy = createCityCollision(surface([lRow]));
    expect(lWithParts.isClear(8, 8, walkerRadius)).toBe(true);
    expect(lLegacy.isClear(8, 8, walkerRadius)).toBe(false);
    expect(lWithParts.isClear(8, 4.2, walkerRadius)).toBe(false);
  });
});
