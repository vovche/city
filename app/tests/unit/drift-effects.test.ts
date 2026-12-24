import { afterEach, beforeEach, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { updateDriftEffects } from '../../src/app/driving';
import type { Session } from '../../src/app/session';
import { createDriftEffects } from '../../src/drive/drift-effects';

const FRAME_S = 1 / 60;
let engine: NullEngine;
let scene: Scene;
let squeals: number;
/** The parts of a session the tyre effects read: the car keeps its last motion when stopped. */
let session: { driveActive: boolean; impact: string | null };
let run: (seconds: number) => void;

beforeEach(() => {
  engine = new NullEngine();
  scene = new Scene(engine);
  squeals = 0;
  session = { driveActive: true, impact: null };
  const drift = createDriftEffects(scene, {
    audio: {
      play: () => {
        squeals++;
        return true;
      },
    },
    roadAt: () => 0,
    puffs: 24,
    light: 1,
  });
  let x = 0;
  const s = {
    get driveActive() {
      return session.driveActive;
    },
    impacts: { kind: () => session.impact },
    drive: {
      pose: () => ({ x, y: 0, z: 0, yaw: 0 }),
      motion: () => ({ travel: 15, slipAngle: 0.7, slide: 1, steer: -1 }),
    },
    drift,
  } as unknown as Session;
  run = seconds => {
    for (let t = 0; t < seconds; t += FRAME_S) {
      if (session.driveActive && !session.impact) x += 15 * FRAME_S;
      updateDriftEffects(s, FRAME_S);
    }
  };
});
afterEach(() => {
  scene.dispose();
  engine.dispose();
});

const smoking = (): boolean => scene.getMeshByName('drift/smoke')!.isEnabled();

test('a drift smokes, squeals and leaves marks', () => {
  run(1);
  expect(smoking()).toBe(true);
  expect(squeals).toBeGreaterThan(3);
  expect(scene.getMeshByName('drift/marks')!.isEnabled()).toBe(true);
});

for (const [what, stop] of [
  ['a train hits the car', () => (session.impact = 'train')],
  ['the player gets out', () => (session.driveActive = false)],
] as const)
  test(`${what} in a drift: silence at once, the smoke fades`, () => {
    run(1);
    const before = squeals;
    stop();
    run(1);
    expect(squeals).toBe(before);
    expect(smoking()).toBe(false);
  });
