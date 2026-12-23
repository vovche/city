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
const { createNearProbe } = await import('../../src/drive/drive');
const { teleportYaw } = await import('../../src/debug/bell-debug');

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

function surface(): any {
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
    cars: [[0, -20, 0, 1, 4.5, 2]],
    bumps: [[0, -60, 1, 4, Math.PI / 2]],
  };
}

/** Yaw 0 drives toward -z; full throttle for `seconds` at 60 Hz. */
function run(probe: ((x: number, z: number) => boolean) | null, seconds: number) {
  const car = createDriveMode(sceneFor(), surface());
  car.setNearProbe(probe);
  car.setActive(true);
  car.place(0, 0, 0);
  let minSpeedAfterBump = Infinity;
  for (let t = 0; t < seconds; t += 1 / 60) {
    car.update(1 / 60, 1, 0, true);
    if (car.pose().z < -61) minSpeedAfterBump = Math.min(minSpeedAfterBump, car.pose().speed);
  }
  return { car, minSpeedAfterBump };
}

describe('M3: parked-car and speed-bump colliders follow the near tiles', () => {
  test('without a probe the parked car is solid (old behaviour)', () => {
    const { car } = run(null, 4);
    expect(car.pose().z).toBeGreaterThan(-20);
  });

  test('on a near tile the parked car blocks the road', () => {
    const { car } = run(() => true, 4);
    expect(car.pose().z).toBeGreaterThan(-20);
  });

  test('on a far or unloaded tile neither the car nor the bump is solid', () => {
    const { car } = run(() => false, 8);
    expect(car.pose().z).toBeLessThan(-61);
    const open = run(() => false, 8);
    const bump = run(() => true, 8);
    // the bump caps the speed to 6 m/s only where it is drawn
    expect(open.car.pose().z).toBeLessThan(-61);
    expect(bump.car.pose().z).toBeGreaterThan(-61);
  });

  test('the probe is live: unloading the tile removes the collider', () => {
    const variants = new Map<string, string>([['a', 'near']]);
    const probe = createNearProbe(
      [{ id: 'a', centre: [0, -50], bounds: [-100, -100, 100, 100] }],
      variants,
    );
    const car = createDriveMode(sceneFor(), surface());
    car.setNearProbe(probe);
    car.setActive(true);
    car.place(0, 0, 0);
    for (let i = 0; i < 120; i++) car.update(1 / 60, 1, 0, false);
    const blockedAt = car.pose().z;
    expect(blockedAt).toBeGreaterThan(-20);
    variants.set('a', 'far');
    for (let i = 0; i < 240; i++) car.update(1 / 60, 1, 0, false);
    expect(car.pose().z).toBeLessThan(blockedAt - 10);
  });
});

describe('createNearProbe', () => {
  const chunks = [
    { id: 'a', centre: [0, 0] as const, bounds: [0, 0, 10, 10] as const },
    { id: 'b', centre: [20, 0] as const },
  ];
  test('uses bounds, falls back to the nearest centre, unloaded is not near', () => {
    const variants = new Map<string, string>([
      ['a', 'near'],
      ['b', 'near'],
    ]);
    const probe = createNearProbe(chunks, variants);
    expect(probe(5, 5)).toBe(true);
    expect(probe(19, 3)).toBe(true);
    variants.set('a', 'far');
    expect(probe(5, 5)).toBe(false);
    variants.delete('b');
    expect(probe(19, 3)).toBe(false);
  });
});

describe('teleport yaw', () => {
  test('a missing or NaN yaw keeps the current heading, never NaN', () => {
    expect(teleportYaw(undefined, 1.25)).toBe(1.25);
    expect(teleportYaw(Number.NaN, 1.25)).toBe(1.25);
    expect(teleportYaw(0.5, 1.25)).toBe(0.5);
    expect(teleportYaw(undefined, undefined)).toBe(0);
    expect(Number.isFinite(teleportYaw(undefined, Number.NaN))).toBe(true);
  });
});
