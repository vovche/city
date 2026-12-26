import { describe, expect, test } from 'bun:test';
import { driveWay, roadFrom } from '../../src/police/pursuit';
import { dryLine, nearestBank } from '../../src/police/shore';
import { isOnWater, isWet } from '../../src/drive/water-rules';

/** A river from x = 10 to x = 50. */
const wet = (x: number): boolean => x > 10 && x < 50;

describe('police and water', () => {
  test('wet ground and a player on the water', () => {
    expect(isWet(98, 100)).toBe(true);
    expect(isWet(101, 100)).toBe(false);
    expect(isWet(98, null)).toBe(false);
    // Floating under the surface, rowing just over it, high on a bridge.
    expect(isOnWater(99.3, 100)).toBe(true);
    expect(isOnWater(100.05, 100)).toBe(true);
    expect(isOnWater(104, 100)).toBe(false);
  });

  test('the bank nearest to the player, kept while it is nearly as good', () => {
    const bank = nearestBank(wet, { x: 20, z: 0 })!;
    expect(wet(bank.x)).toBe(false);
    expect(bank.x).toBeLessThanOrEqual(10);
    expect(nearestBank(wet, { x: 42, z: 0 }, bank)).not.toBe(bank);
    expect(nearestBank(wet, { x: 22, z: 1 }, bank)).toBe(bank);
  });

  test('a line over the river is not dry', () => {
    expect(dryLine(wet, { x: 0, z: 0 }, { x: 8, z: 0 })).toBe(true);
    expect(dryLine(wet, { x: 0, z: 0 }, { x: 60, z: 0 })).toBe(false);
  });

  test('a car by road stops before the water', () => {
    const car = { x: 0, z: 0, yaw: -Math.PI / 2, speed: 0, s: 0 };
    const way = roadFrom(car, [{ x: 40, z: 0 }]);
    for (let i = 0; i < 600; i++) driveWay(car, way, 20, 1 / 60, wet);
    expect(car.x).toBeLessThanOrEqual(10);
    expect(car.x).toBeGreaterThan(5);
  });
});
