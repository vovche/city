// What pedestrians do besides walking: company, waiting, noticing cars and the viewer.
import { describe, expect, test } from 'bun:test';
import type { CityCollision } from '../../src/drive/city-collision';
import type { MovingBody } from '../../src/drive/impact-geometry';
import {
  createMood,
  hopSide,
  STARTLED_S,
  stepMood,
  talkTogether,
  type Walker,
} from '../../src/render/pedestrian-behaviour';
import type { PedestrianSurface } from '../../src/render/pedestrian-network';
import { createPedestrianSim, type SimPed } from '../../src/render/pedestrian-sim';
import { habitOf } from '../../src/render/pedestrian-traits';

const STEP_S = 1 / 60;
const FAR_VIEWER = { x: 1000, z: 1000, speed: 0 };

/** Stands at the origin of a lane that runs along +x. */
function walker(id = 1, x = 0): Walker {
  return { id, x, z: 0, yaw: 0, laneX: 1, laneZ: 0, mood: createMood() };
}
/** A car driving along +x whose middle is at (x, z). */
function car(x: number, z: number, speed: number): MovingBody {
  const at = (from: number) => ({ x: from, y: 0, z, yaw: Math.PI / 2 });
  return { from: at(x - speed * STEP_S), to: at(x), length: 4, width: 1.8, height: 1.5 };
}

describe('a fast car close by', () => {
  test('makes people hop away from its side, whichever side that is', () => {
    // The lane side +1 is +z for a lane along +x.
    expect(hopSide(walker(), car(-8, -1.6, 14), STEP_S)).toBe(1);
    expect(hopSide(walker(), car(-8, 1.6, 14), STEP_S)).toBe(-1);
  });

  test('is ignored when slow, far, gone past or certain to hit', () => {
    expect(hopSide(walker(), car(-8, -1.6, 3), STEP_S)).toBe(0);
    expect(hopSide(walker(), car(-60, -1.6, 14), STEP_S)).toBe(0);
    expect(hopSide(walker(), car(-8, -5, 14), STEP_S)).toBe(0);
    expect(hopSide(walker(), car(6, -1.6, 14), STEP_S)).toBe(0);
    expect(hopSide(walker(), car(-8, -0.1, 14), STEP_S)).toBe(0);
  });

  test('the hop moves them aside, they look at the car, then return to their lane', () => {
    const who = walker();
    stepMood(who, undefined, STEP_S, FAR_VIEWER, [car(-8, -1.6, 14)]);
    expect(who.mood.gazing).toBe(true);
    expect(who.mood.hopS).toBeLessThan(STARTLED_S);
    let widest = 0;
    for (let t = 0; t < 3; t += STEP_S) {
      stepMood(who, undefined, STEP_S, FAR_VIEWER, []);
      widest = Math.max(widest, who.mood.sideM);
    }
    expect(widest).toBeGreaterThan(0.6);
    expect(who.mood.sideM).toBe(0);
  });
});

test('people who talk face each other and part when the talk is over', () => {
  const [a, b] = [walker(1, 0), walker(2, 1)];
  // Yaw of the lane direction +x.
  talkTogether(a, b, -Math.PI / 2);
  const facing = (who: Walker): number => -Math.sin(who.mood.faceYaw!);
  expect(facing(a)).toBeCloseTo(1);
  expect(facing(b)).toBeCloseTo(-1);
  stepMood(a, b, STEP_S, FAR_VIEWER, undefined);
  expect([a.mood.gazeX, a.mood.gazeZ]).toEqual([1, 0]);
  a.mood.waitS = STEP_S / 2;
  stepMood(a, b, STEP_S, FAR_VIEWER, undefined);
  stepMood(b, a, STEP_S, FAR_VIEWER, undefined);
  expect([a.mood.company, b.mood.company, b.mood.waitS]).toEqual(['none', 'none', 0]);
});

test('some people wave at a calm viewer in front of them, nobody at a racing one', () => {
  const waves = (speed: number, z: number): number =>
    Array.from({ length: 60 }, (_, i) => {
      const who = walker(i + 1);
      stepMood(who, undefined, STEP_S, { x: 0, z, speed }, undefined);
      return who.mood.waveS > 0;
    }).filter(Boolean).length;
  // Yaw 0 looks to -z.
  expect(waves(0, -6)).toBeGreaterThan(15);
  expect(waves(0, -6)).toBeLessThan(55);
  expect(waves(20, -6)).toBe(0);
  expect(waves(0, 6)).toBe(0);
});

test('habits are stable, runners keep their hands free, umbrellas come out in the evening', () => {
  const ids = Array.from({ length: 400 }, (_, i) => i + 1);
  expect(ids.map(id => habitOf(id, 'woman', false, false))).toEqual(
    ids.map(id => habitOf(id, 'woman', false, false)),
  );
  expect(ids.every(id => habitOf(id, 'man', true, true) === 'plain')).toBe(true);
  const umbrellas = (evening: boolean): number =>
    ids.filter(id => habitOf(id, 'man', false, evening) === 'umbrella').length;
  expect(umbrellas(false)).toBe(0);
  expect(umbrellas(true)).toBeGreaterThan(30);
  expect(new Set(ids.map(id => habitOf(id, 'girl', false, false))).has('balloon')).toBe(true);
});

describe('company in the simulation', () => {
  const collision = { walkHeight: () => 0, isClear: () => true } as unknown as CityCollision;
  const street = (z: number): [string, number[][]] => [
    'residential',
    [
      [0, z],
      [300, z],
    ],
  ];
  const surface = {
    spawn: { x: 0, z: 0, yaw: 0 },
    terrain: { x0: -500, z0: -500, cell: 10, n: 100, heights: [] },
    buildings: [],
    roads: [street(0), street(30), street(60)],
    regionRoads: [],
  } as unknown as PedestrianSurface;
  const crowd = () => {
    const sim = createPedestrianSim(collision, surface);
    sim.force(32);
    sim.update(STEP_S, 150, 80, 0);
    return sim;
  };
  const pairs = (sim: ReturnType<typeof crowd>, company: string): [SimPed, SimPed][] =>
    [...sim.values()]
      .filter(ped => ped.mood.company === company && ped.mood.partner > ped.id)
      .map(ped => [ped, sim.get(ped.mood.partner)!]);

  test('friends count as people and friends keep side by side', () => {
    const sim = crowd();
    expect(sim.count()).toBe(32);
    const walkers = pairs(sim, 'walk');
    expect(walkers.length).toBeGreaterThan(0);
    for (let i = 0; i < 300; i++) sim.update(STEP_S, 150, 80, 0);
    for (const [a, b] of walkers) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeWithin(0.5, 1);
  });

  test('people who talk stand still a step apart', () => {
    const sim = crowd();
    const talkers = pairs(sim, 'chat');
    expect(talkers.length).toBeGreaterThan(0);
    for (let i = 0; i < 120; i++) sim.update(STEP_S, 150, 80, 0);
    for (const [a, b] of talkers) {
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeWithin(0.8, 1.2);
      expect(a.walking || b.walking).toBe(false);
    }
  });
});
