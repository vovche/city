import { describe, expect, test } from 'bun:test';
import { createCityCollision } from '../../src/drive/city-collision';

/** Inner city terrain is flat at 0; the outer region grid is flat at 50 m. */
const surface = {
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
  regionTerrain: {
    x0: -4000,
    z0: -4000,
    cell: 8000,
    n: 1,
    heights: [
      [50, 50],
      [50, 50],
    ],
  },
  buildings: [] as number[][],
  regionBuildings: [[1200, -10, 1220, -10, 1220, 10, 1200, 10, 50, 55]],
};

describe('region drive surface', () => {
  test('height, walk height and bounds follow the region grid outside the city', () => {
    const collision = createCityCollision(surface);
    expect(collision.heightAt(0, 0)).toBeCloseTo(0, 9);
    expect(collision.heightAt(2000, 0)).toBeCloseTo(50, 9);
    expect(collision.walkHeight(2000, 0)).toBeCloseTo(50, 9);
    expect(collision.bounds()).toEqual({ minX: -4000, maxX: 4000, minZ: -4000, maxZ: 4000 });
  });

  test('outer region buildings are solid colliders', () => {
    const collision = createCityCollision(surface);
    expect(collision.collideCircle(1210, 0, 1).hit).toBe(true);
    expect(collision.collideCircle(900, 0, 1).hit).toBe(false);
    expect(collision.buildingCount()).toBe(1);
  });
});
