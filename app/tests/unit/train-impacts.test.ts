import { afterEach, describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import {
  createCrossingDynamics,
  parseCrossingManifest,
  TRAIN_LENGTH,
  type CrossingDynamics,
} from '../../src/drive/crossing-dynamics';
import { bodiesHit, hitsPerson, type MovingBody } from '../../src/drive/impact-geometry';

const disposers: (() => void)[] = [];
afterEach(() => {
  for (const dispose of disposers.splice(0).reverse()) dispose();
});

type Point = [number, number, number];

function crossing(id: string, x: number, z: number) {
  return {
    id,
    name: id,
    centre: [x, z],
    road: [0, 1],
    rail: [1, 0],
    barriers: [],
    signals: [],
  };
}

function build(
  crossings: [string, number, number][],
  rails: Point[][],
): { dynamics: CrossingDynamics; scene: Scene } {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  disposers.push(
    () => engine.dispose(),
    () => scene.dispose(),
  );
  const manifest = parseCrossingManifest({
    format: 'bell-okhtyrka-crossings',
    version: 1,
    crossings: crossings.map(c => crossing(...c)),
    rails: rails.map((points, i) => ({ id: `rail${i}`, points })),
  })!;
  return { dynamics: createCrossingDynamics(scene, manifest), scene };
}

/** One straight 2 km track along +x at rail height 10. */
const straight = () =>
  build(
    [['mid', 1000, 0]],
    [
      [
        [0, 10, 0],
        [2000, 10, 0],
      ],
    ],
  );

function moving(dynamics: CrossingDynamics): MovingBody[] {
  const out: MovingBody[] = [];
  dynamics.forEachMovingTrain(body => out.push(structuredClone(body)));
  return out;
}

const hit = (bodies: MovingBody[], x: number, z = 0, y = 10): boolean =>
  bodies.some(body => hitsPerson(body, { x, y, z }));

describe('moving train bodies', () => {
  test('one full-sized box per car, taken from the car transforms', () => {
    const { dynamics, scene } = straight();
    expect(moving(dynamics)).toEqual([]);
    dynamics.debug.setTrainArc(500);
    const start = scene.meshes
      .filter(m => m.name.startsWith('dynamic/train'))
      .map(m => m.position.x)
      .sort((a, b) => a - b);
    dynamics.update(0.05);
    const bodies = moving(dynamics);
    expect(bodies.map(b => b.length)).toEqual([16.6, 23.6, 23.6, 23.6]);
    for (const b of bodies) {
      expect([b.width, b.height, b.from.y]).toEqual([3.16, 3.6, 10]);
      expect(b.to.x - b.from.x).toBeCloseTo(0.7, 6);
      expect(b.from.yaw).toBeCloseTo(Math.PI / 2, 6);
    }
    expect(bodies.map(b => b.from.x).sort((a, b) => a - b)).toEqual(start);
  });

  test('hits on the track and at the flank, not beyond, beside or above it', () => {
    const { dynamics } = straight();
    dynamics.debug.setTrainArc(500);
    dynamics.update(0.05);
    const bodies = moving(dynamics);
    expect(hit(bodies, 500.5)).toBe(true);
    expect(hit(bodies, 450)).toBe(true);
    expect(hit(bodies, 450, 1.9)).toBe(true);
    expect(hit(bodies, 450, 2.1)).toBe(false);
    expect(hit(bodies, 503)).toBe(false);
    expect(hit(bodies, 500 - TRAIN_LENGTH - 3)).toBe(false);
    expect(hit(bodies, 450, 0, 14.5)).toBe(false);
  });

  test('sweeps the other way in reverse travel and into a stopped car', () => {
    const { dynamics } = straight();
    dynamics.debug.setTrainArc(500, -1);
    const stopped = { x: 495, y: 10, z: 0, yaw: 0 };
    const car = { from: stopped, to: stopped, length: 4, width: 1.8, height: 1.5 };
    dynamics.update(0.05);
    for (const body of moving(dynamics)) expect(body.to.x - body.from.x).toBeCloseTo(-0.7, 6);
    expect(moving(dynamics).some(b => bodiesHit(b, car))).toBe(false);
    dynamics.debug.setTrainArc(497, -1);
    dynamics.update(0.1);
    expect(moving(dynamics).some(b => bodiesHit(b, car))).toBe(true);
    // The car does not stop the train.
    expect(dynamics.debug.state().train.arc).toBeCloseTo(495.6, 6);
  });

  test('nothing while paused, at dt 0, after a debug jump or snap', () => {
    const { dynamics } = straight();
    dynamics.debug.setTrainArc(500);
    dynamics.update(0.05);
    expect(moving(dynamics)).toHaveLength(4);
    dynamics.debug.setTrainArc(1500);
    expect(moving(dynamics)).toEqual([]);
    dynamics.update(0);
    expect(moving(dynamics)).toEqual([]);
    dynamics.update(0.05);
    // The first step after a jump starts where the train was put.
    for (const body of moving(dynamics)) expect(body.to.x - body.from.x).toBeCloseTo(0.7, 6);
    dynamics.debug.pause(true);
    dynamics.update(0.05);
    expect(moving(dynamics)).toEqual([]);
    dynamics.debug.pause(false);
    dynamics.update(0.05);
    dynamics.debug.snap();
    expect(moving(dynamics)).toEqual([]);
  });

  test('arrives at the end, then stands; turning round is not a sweep', () => {
    const { dynamics } = straight();
    dynamics.debug.setTrainArc(1999.8);
    dynamics.update(0.05);
    const arrival = moving(dynamics);
    expect(arrival).toHaveLength(4);
    for (const body of arrival) {
      expect(body.to.x - body.from.x).toBeCloseTo(0.2, 6);
      expect(body.to.yaw).toBeCloseTo(body.from.yaw, 6);
    }
    expect(dynamics.debug.state().train.direction).toBe(-1);
    for (let i = 0; i < 159; i++) {
      dynamics.update(0.05);
      expect(moving(dynamics)).toEqual([]);
    }
    // The rest of the dwell, then the first step back.
    dynamics.update(0.1);
    dynamics.update(0.05);
    expect(moving(dynamics)).toHaveLength(4);
    for (const body of moving(dynamics)) expect(body.to.x - body.from.x).toBeCloseTo(-0.7, 6);
  });

  test('a train waiting for shared track is not listed, and no sweep ever jumps', () => {
    const { dynamics } = build(
      [
        ['trunk', 500, 0],
        ['main', 2500, 0],
        ['branch', 2500, 300],
      ],
      [
        [
          [0, 10, 0],
          [1000, 10, 0],
        ],
        [
          [1000, 10, 0],
          [3000, 10, 0],
        ],
        [
          [1000, 10, 0],
          [1500, 10, 100],
          [2000, 10, 250],
          [2500, 10, 300],
          [3000, 10, 300],
        ],
      ],
    );
    const dt = 0.5;
    let waits = 0;
    for (let step = 0; step < 6000; step++) {
      const before = dynamics.debug.state().trains;
      dynamics.update(dt);
      const after = dynamics.debug.state().trains;
      const travelled = after.filter((t, i) => t.arc !== before[i]!.arc).length;
      waits += after.filter(t => t.waiting).length;
      const bodies = moving(dynamics);
      expect(bodies).toHaveLength(4 * travelled);
      for (const b of bodies) {
        expect(Math.hypot(b.to.x - b.from.x, b.to.z - b.from.z)).toBeLessThan(14 * dt + 0.5);
      }
    }
    expect(waits).toBeGreaterThan(0);
  });
});
