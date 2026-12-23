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
const { createCrossingDynamics, parseCrossingManifest, ARM_BLOCK_AT, chooseCrossingRoutes } =
  await import('../../src/drive/crossing-dynamics');
import type { DynamicObstacles } from '../../src/drive/drive';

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

function surface() {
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
  };
}

/**
 * Arm A along x at z = -5 and (when `two`) arm B at z = +5, both from x = 5 (hinge) to x = 0
 * (tip), one crossing `x`; `down` is switchable. The deck is the strip between them.
 */
function fakeArms(two = false) {
  const state = { down: true, visits: 0 };
  const provider: DynamicObstacles = {
    forEachArm(minX, minZ, maxX, maxZ, visit) {
      if (maxX < 0 || minX > 5) return;
      if (maxZ >= -5 && minZ <= -5) {
        state.visits++;
        visit(0, 'x', 5, -5, 0, -5, state.down);
      }
      if (two && maxZ >= 5 && minZ <= 5) visit(1, 'x', 5, 5, 0, 5, state.down);
    },
    onDeck: (_slot, x, z) => two && Math.abs(z) < 5 && x > -3 && x < 8,
  };
  return { state, provider };
}

/** Yaw 0 drives toward −z. Returns the car after `seconds` of full throttle at 60 Hz. */
function drive(startZ: number, state: ReturnType<typeof fakeArms>, seconds: number, dt = 1 / 60) {
  const car = createDriveMode(sceneFor(), surface());
  car.setObstacles(state.provider);
  car.setActive(true);
  car.place(2, startZ, 0);
  let maxSpeed = 0;
  for (let t = 0; t < seconds; t += dt) {
    car.update(dt, 1, 0, false);
    maxSpeed = Math.max(maxSpeed, car.pose().speed);
  }
  return { car, maxSpeed };
}

describe('lowered arm vs the car', () => {
  test('a car driving at the arm stops in front of it and stays there', () => {
    const arms = fakeArms();
    const { car, maxSpeed } = drive(25, arms, 6);
    const pose = car.pose();
    expect(maxSpeed).toBeGreaterThan(10);
    expect(pose.z).toBeGreaterThanOrEqual(-5 + 2.2 - 1e-6);
    expect(pose.z).toBeLessThan(-5 + 2.2 + 0.3);
    expect(Math.abs(pose.speed)).toBeLessThan(0.6);
  });

  test('with the arm up the car drives straight through', () => {
    const arms = fakeArms();
    arms.state.down = false;
    const { car } = drive(25, arms, 6);
    expect(car.pose().z).toBeLessThan(-20);
  });

  test('the full-step segment cannot tunnel at 100 km/h with 0.05 s frames', () => {
    const arms = fakeArms();
    const car = createDriveMode(sceneFor(), surface());
    car.setObstacles(arms.provider);
    car.setActive(true);
    car.place(2, 60, 0);
    for (let i = 0; i < 400; i++) car.update(0.05, 1, 0, true);
    expect(car.pose().z).toBeGreaterThanOrEqual(-5 + 2.2 - 1e-6);
  });

  test('a car inside the arm radius when the arm drops is not trapped', () => {
    const arms = fakeArms();
    arms.state.down = false;
    const car = createDriveMode(sceneFor(), surface());
    car.setObstacles(arms.provider);
    car.setActive(true);
    car.place(2, -4, 0);
    car.update(1 / 60, 1, 0, false);
    arms.state.down = true;
    for (let i = 0; i < 360; i++) car.update(1 / 60, 1, 0, false);
    expect(car.pose().z).toBeLessThan(-12);
    // …and once clear it is not blocked by the same arm if it comes back: it must stop.
    // The city top speed is now 120/250 km/h, so the forward leg covers much more ground than
    // before; the return leg gets enough steps to actually reach the arm again.
    for (let i = 0; i < 3000; i++) car.update(1 / 60, -1, 0, false);
    expect(car.pose().z).toBeGreaterThanOrEqual(-5 - 2.2 - 0.6);
  });

  test('a car on the deck when both arms drop can leave through either arm', () => {
    for (const throttle of [1, -1]) {
      const arms = fakeArms(true);
      arms.state.down = false;
      const car = createDriveMode(sceneFor(), surface());
      car.setObstacles(arms.provider);
      car.setActive(true);
      car.place(2, 0, 0);
      car.update(1 / 60, 0, 0, false);
      arms.state.down = true;
      let maxSpeed = 0;
      for (let i = 0; i < 600; i++) {
        car.update(1 / 60, throttle, 0, false);
        maxSpeed = Math.max(maxSpeed, Math.abs(car.pose().speed));
      }
      expect(Math.abs(car.pose().z)).toBeGreaterThan(30);
      expect(maxSpeed).toBeGreaterThan(5);
    }
  });

  test('a car outside is stopped by the first arm of a two-arm crossing', () => {
    const arms = fakeArms(true);
    const { car } = drive(25, arms, 6);
    expect(car.pose().z).toBeGreaterThanOrEqual(5 + 2.2 - 1e-6);
    expect(Math.abs(car.pose().speed)).toBeLessThan(0.6);
  });

  test('no provider means no change', () => {
    const car = createDriveMode(sceneFor(), surface());
    car.setActive(true);
    car.place(2, 25, 0);
    for (let i = 0; i < 360; i++) car.update(1 / 60, 1, 0, false);
    expect(car.pose().z).toBeLessThan(-5);
  });
});

describe('crossing arm provider', () => {
  test('reports arms as down only once the arm has come down far enough', () => {
    const manifest = parseCrossingManifest({
      format: 'bell-okhtyrka-crossings',
      version: 1,
      lamp: {},
      crossings: [
        {
          id: 'c',
          name: 'c',
          centre: [500, 0.5],
          road: [0, 1],
          rail: [1, 0],
          halfLength: 1.5,
          halfWidth: 4,
          barriers: [
            { x: 505, z: -5.5, y: 11, angle: -Math.PI / 2, length: 5, side: -1 },
            { x: 495, z: 6.5, y: 11, angle: Math.PI / 2, length: 5, side: 1 },
          ],
          signals: [],
        },
      ],
      rails: [
        {
          id: 'r',
          points: [
            [0, 10, 0.5],
            [1000, 10, 0.5],
          ],
        },
      ],
    })!;
    const dynamics = createCrossingDynamics(sceneFor(), manifest, chooseCrossingRoutes(manifest));
    const seen: { slot: number; id: string; down: boolean; ax: number; bx: number }[] = [];
    const visit = (
      slot: number,
      id: string,
      ax: number,
      _az: number,
      bx: number,
      _bz: number,
      down: boolean,
    ) => seen.push({ slot, id, down, ax, bx });
    const query = () => {
      seen.length = 0;
      dynamics.obstacles.forEachArm(490, -20, 510, 20, visit);
      return seen.map(s => s.down);
    };
    expect(query()).toEqual([false, false]);
    dynamics.debug.trigger('c', true);
    for (let i = 0; i < 60; i++) dynamics.update(1 / 60);
    const partial = dynamics.debug.state().crossings[0]!.arm;
    expect(partial).toBeGreaterThan(0);
    expect(partial).toBeLessThan(ARM_BLOCK_AT);
    expect(query()).toEqual([false, false]);
    dynamics.debug.snap();
    expect(query()).toEqual([true, true]);
    expect(dynamics.obstacles.onDeck(0, 500, 0.5)).toBe(true);
    expect(dynamics.obstacles.onDeck(0, 500, 40)).toBe(false);
    expect(dynamics.obstacles.onDeck(0, 520, 0.5)).toBe(false);
    expect(seen[0]).toMatchObject({ slot: 0, id: 'c', ax: 505, bx: 500 });
    // A query box away from the arms visits none.
    seen.length = 0;
    dynamics.obstacles.forEachArm(0, 0, 10, 10, visit);
    expect(seen).toHaveLength(0);
    dynamics.debug.trigger('c', false);
    for (let i = 0; i < 300; i++) dynamics.update(1 / 60);
    expect(query()).toEqual([false, false]);
    dynamics.dispose();
  });
});

describe('city speeds', () => {
  const KMH = 3.6;
  const run = (seconds: number, boost: boolean) => {
    const arms = fakeArms();
    arms.state.down = false;
    const car = createDriveMode(sceneFor(), surface());
    car.setObstacles(arms.provider);
    car.setActive(true);
    car.place(0, 400, 0);
    const steps = Math.round(seconds / 0.05);
    for (let i = 0; i < steps; i++) car.update(0.05, 1, 0, boost);
    return car.pose().speed;
  };

  test('cruising tops out at 120 km/h', () => {
    const speed = run(20, false);
    expect(speed).toBeGreaterThan(118 / KMH);
    expect(speed).toBeLessThanOrEqual(120 / KMH + 1e-6);
  });

  test('Shift tops out at 250 km/h', () => {
    const speed = run(30, true);
    expect(speed).toBeGreaterThan(247 / KMH);
    expect(speed).toBeLessThanOrEqual(250 / KMH + 1e-6);
  });

  test('a 250 km/h frame cannot tunnel through the lowered arm', () => {
    const arms = fakeArms();
    const car = createDriveMode(sceneFor(), surface());
    car.setObstacles(arms.provider);
    car.setActive(true);
    car.place(2, 60, 0);
    for (let i = 0; i < 400; i++) car.update(0.05, 1, 0, true);
    expect(car.pose().z).toBeGreaterThanOrEqual(-5 + 2.2 - 1e-6);
    expect(car.pose().z).toBeLessThan(-5 + 2.2 + 0.3);
    expect(Math.abs(car.pose().speed)).toBeLessThan(0.6);
  });
});
