import { describe, expect, test } from 'bun:test';
import { createCityCollision } from '../../src/drive/city-collision';

const flat = {
  x0: -100,
  z0: -100,
  cell: 100,
  n: 2,
  heights: [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ],
};
// a front fence along z = 0 with a gate of 3.2 m in the middle
const collision = createCityCollision({
  terrain: flat,
  buildings: [],
  regionFences: [
    [-20, 0, -1.6, 0],
    [1.6, 0, 20, 0],
  ],
});

describe('village fences', () => {
  test('stop a walker and a car', () => {
    expect(collision.collideCircle(8, 0.2, 0.35).hit).toBe(true);
    expect(collision.collideCircle(8, 0.9, 1.1).hit).toBe(true);
  });

  test('leave the gate open for both', () => {
    expect(collision.isClear(0, 0, 0.35)).toBe(true);
    expect(collision.isClear(0, 0, 1.1)).toBe(true);
  });

  test('are not buildings', () => {
    expect(collision.buildingCount()).toBe(0);
  });
});
