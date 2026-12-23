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

/** Flat 2 km square at y = 0. `cars` stays absent (not empty) when omitted. */
function surface(cars?: number[][]) {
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
    buildings: [],
    ...(cars === undefined ? {} : { cars }),
  };
}

const CAR_LENGTH = 4.3;
const CAR_WIDTH = 1.86;
/** [cx, cz, tx, tz, length, width]; the body points along +z. */
const parkedAlongZ = (x: number, z: number): number[] => [x, z, 0, 1, CAR_LENGTH, CAR_WIDTH];

/** Yaw 0 drives toward −z. Returns the car after `seconds` of full throttle at 60 Hz. */
function drive(input: ReturnType<typeof surface>, startX: number, startZ: number, seconds: number) {
  const car = createDriveMode(sceneFor(), input);
  car.setActive(true);
  car.place(startX, startZ, 0);
  let maxSpeed = 0;
  for (let t = 0; t < seconds; t += 1 / 60) {
    car.update(1 / 60, 1, 0, false);
    maxSpeed = Math.max(maxSpeed, car.pose().speed);
  }
  return { car, maxSpeed };
}

describe('parked cars', () => {
  test('a car parked in the lane stops the moving car in front of it', () => {
    const { car, maxSpeed } = drive(surface([parkedAlongZ(2, -20)]), 2, 25, 6);
    const pose = car.pose();
    const stop = -20 + CAR_LENGTH / 2 + 1.35;
    expect(maxSpeed).toBeGreaterThan(10);
    expect(pose.z).toBeGreaterThanOrEqual(stop - 1e-6);
    expect(pose.z).toBeLessThan(stop + 0.4);
  });

  test('a car across the lane blocks at its narrow half-width, not half-length', () => {
    // Direction (1, 0): 4.3 m along x, 1.86 m along z.
    const { car } = drive(surface([[2, -20, 1, 0, CAR_LENGTH, CAR_WIDTH]]), 2, 25, 6);
    const stop = -20 + CAR_WIDTH / 2 + 1.35;
    expect(car.pose().z).toBeGreaterThanOrEqual(stop - 1e-6);
    expect(car.pose().z).toBeLessThan(stop + 0.4);
  });

  test('cars parked outside the lane do not block the drive', () => {
    const rows = [parkedAlongZ(6, -20), parkedAlongZ(-4, -35)];
    const { car } = drive(surface(rows), 2, 25, 6);
    expect(car.pose().z).toBeLessThan(-30);
  });

  test('rows without cars drive exactly as before', () => {
    for (const input of [surface(), surface([])]) {
      const { car } = drive(input, 2, 25, 8);
      expect(car.pose().z).toBeLessThan(-40);
    }
  });

  test('malformed rows are ignored, a valid row next to them still blocks', () => {
    // JSON from an older or broken generator: strings, short rows, zero or tiny sizes.
    const invalid: unknown[] = [
      [2, -20, 0, 1, CAR_LENGTH],
      ['2', -20, 0, 1, CAR_LENGTH, CAR_WIDTH],
      [2, -20, 0, 1, 1.9, CAR_WIDTH],
      [2, -20, 0, 1, CAR_LENGTH, 0.9],
      [2, -20, 0, 1, CAR_LENGTH, 0],
      [2, -20, 0, 0, CAR_LENGTH, CAR_WIDTH],
      [2, -20, 0, 1, Number.NaN, CAR_WIDTH],
      [2, -20, 0, 1, Number.POSITIVE_INFINITY, CAR_WIDTH],
      null,
    ];
    const rows = [...invalid, parkedAlongZ(2, -40)] as unknown as number[][];
    const { car } = drive(surface(rows), 2, 25, 8);
    const pose = car.pose();
    const stop = -40 + CAR_LENGTH / 2 + 1.35;
    // Had any row at z = −20 been accepted, the car would have stopped near −16.5.
    expect(pose.z).toBeGreaterThanOrEqual(stop - 1e-6);
    expect(pose.z).toBeLessThan(stop + 0.4);
  });

  test('3200 parked cars stay queryable and leave an open lane passable', () => {
    const rows: number[][] = [];
    for (let ix = 0; ix < 80; ix++) {
      for (let iz = 0; iz < 40; iz++) rows.push(parkedAlongZ(10 + ix * 20, -800 + iz * 20));
    }
    expect(rows).toHaveLength(3200);
    const { car } = drive(surface(rows), 2, 25, 6);
    expect(car.pose().z).toBeLessThan(-20);
  });
});
