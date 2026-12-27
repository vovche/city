import { describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { settle } from '../../src/army/armour';
import { CARRIER, chase, dispatch } from '../../src/army/carrier';
import type { RoadRow } from '../../src/police/route';
import { createCarrier } from '../../src/render/army/carrier';
import { contacts } from '../../src/ui/pursuit-map';

const goal = { x: 0, z: 0, yaw: 0 };
const street: RoadRow[] = [
  [
    'primary',
    [
      [0, -200],
      [0, 200],
    ],
  ],
];
const free = () => true;

describe('wheeled pursuit', () => {
  test('the two vehicles join on opposing road approaches, brake and stop clear of the player', () => {
    for (const lead of [false, true]) {
      const car = dispatch(street, goal, free, lead)!;
      expect(Math.sign(car.z)).toBe(lead ? -1 : 1);
      expect(car).toMatchObject({ length: CARRIER.length, width: CARRIER.width });
      for (let i = 0; i < 540; i++) {
        chase(car, 1 / 60, goal, true, street, free);
        expect(Math.hypot(car.x, car.z)).toBeGreaterThan(13);
      }
      expect(car.speed).toBeLessThan(0.05);
      expect(Math.hypot(car.x, car.z)).toBeLessThan(14.2);
      expect(car.leftM).not.toEqual(car.rightM);
      expect(Math.abs(car.lean)).toBeLessThan(0.004);
      expect(Math.abs(car.braking)).toBeLessThan(0.004);
    }
  });
  test('blocked wheels cannot pivot in place or add distance, and find room in reverse', () => {
    const car = dispatch(street, goal, free, false)!;
    const { x, z, yaw } = car;
    for (let i = 0; i < 40; i++) chase(car, 1 / 60, goal, true, street, () => false);
    expect(car).toMatchObject({ x, z, yaw, leftM: 0, rightM: 0, speed: 0 });
    for (let i = 0; i < 12; i++) chase(car, 1 / 60, goal, true, street, free);
    expect(car.z).toBeGreaterThan(z);
    expect(car.speed).toBeLessThan(0);
    expect(car.leftM).toBeLessThan(0);
    expect(car.rightM).toBeLessThan(0);
  });
  test('no deployment with no opening, no straight crossing without a road, and slope at the tyres', () => {
    expect(dispatch(street, goal, () => false, true)).toBeNull();
    const car = dispatch(street, goal, free, false)!;
    chase(car, 0.1, goal, false, [], free);
    expect(car.speed).toBe(0);
    settle(car, (x, z) => 2 + x * 0.05 - z * 0.1, 2 * CARRIER.axle, CARRIER.track);
    expect(car.pitch).toBeCloseTo(Math.atan(0.1));
    expect(car.roll).toBeCloseTo(Math.atan(0.05));
  });
});

test('two vehicles share geometry, have independent poses and release every part', () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    const t = dispatch(street, goal, free, true)!;
    const a = createCarrier(scene),
      b = createCarrier(scene);
    const triangles = () => scene.meshes.reduce((sum, m) => sum + m.getTotalIndices() / 3, 0);
    expect(scene.meshes).toHaveLength(14);
    expect(new Set(scene.meshes.map(m => m.geometry)).size).toBe(4);
    expect(new Set(scene.meshes.map(m => m.material)).size).toBe(1);
    expect(triangles()).toBeLessThan(40000);
    a.update(0.1, t, true);
    b.update(0.1, { ...t, x: t.x + 11 }, true);
    expect(b.muzzle().x - a.muzzle().x).toBeCloseTo(11);
    a.dispose();
    expect(scene.meshes).toHaveLength(7);
    b.recoil();
    b.update(0.05, t, true);
    expect(Number.isFinite(b.muzzle().x)).toBe(true);
    b.dispose();
    expect(scene.meshes).toHaveLength(0);
    const c = createCarrier(scene, false);
    expect(triangles()).toBeLessThan(12000);
    c.dispose();
  } finally {
    engine.dispose();
  }
});

test('four icons on the same bearing stay separate, with the warning source at the true position', () => {
  for (const z of [0, 20, 37, 48, 69, 82, 122, 230]) {
    const target = { x: 0, z };
    const pins = contacts(
      {
        carrier: target,
        escort: target,
        tank: target,
        helicopter: { ...target, searching: true },
        shot: { unit: 'escort' },
      },
      goal,
      2,
      177,
    );
    expect(pins).toHaveLength(4);
    expect(pins[0]?.unit).toBe('escort');
    expect(pins[0]?.x).toBeCloseTo(0);
    for (const a of pins) {
      expect(Math.hypot(a.x, a.y)).toBeLessThan(177.01);
      expect(Math.hypot(a.x, a.y)).toBeGreaterThan(44);
      for (const b of pins)
        if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(41);
    }
  }
});
