import { describe, expect, test } from 'bun:test';
import { createCityCollision } from '../../src/drive/city-collision';
import { railRows } from '../../src/drive/rail-colliders';

/** A railing along z at x = 0 with its collider, and a curb 1.9 m inside (towards -x). */
const box = (x: number, width: number): number[] => [
  x - width / 2,
  0,
  x - width / 2,
  4,
  x + width / 2,
  4,
  x + width / 2,
  0,
  0,
  2,
];
const railings = [[0, 1, 0, 0, 1, 4]];
const buildings = [box(0, 0.18), box(-1.9, 0.3), box(-8, 6)];
const collision = () =>
  createCityCollision({
    terrain: {
      x0: -50,
      z0: -50,
      cell: 100,
      n: 1,
      heights: [
        [0, 0],
        [0, 0],
      ],
    },
    buildings,
    railings,
  });

describe('bridge railing', () => {
  test('finds the railing among the colliders', () => {
    expect([...railRows(buildings, railings)]).toEqual([0]);
  });

  test('the hole lets the whole car through', () => {
    // Three short pieces in a row, as in the map.
    const piece = (z: number): number[] => [-0.09, z, -0.09, z + 2.5, 0.09, z + 2.5, 0.09, z, 0, 2];
    const rows = [piece(0), piece(2.5), piece(5)];
    const city = createCityCollision({
      terrain: {
        x0: -50,
        z0: -50,
        cell: 100,
        n: 1,
        heights: [
          [0, 0],
          [0, 0],
        ],
      },
      buildings: rows,
      railings: [[0, 1, 0, 0, 1, 2.5, 0, 1, 5, 0, 1, 7.5]],
    });
    expect(city.breakRails(-1.5, 3.75, 1.35, 9, 0)).toHaveLength(3);
    for (let x = -1.5; x < 2; x += 0.25)
      expect(city.collideCircle(x, 3.75, 1.35, undefined, true, true).hit).toBe(false);
  });

  test('a slow car is stopped, a fast one goes through, then it can be mended', () => {
    const city = collision();
    expect(city.breakRails(-1, 2, 1.35, 3, 0)).toEqual([]);
    expect(city.collideCircle(-0.3, 2, 0.3).hit).toBe(true);
    // Sight and cameras look over it.
    expect(city.collideCircle(-0.3, 2, 0.3, undefined, true).hit).toBe(false);
    const broken = city.breakRails(-1, 2, 1.35, 12, 0);
    expect(broken).toHaveLength(1);
    expect(city.collideCircle(0, 2, 0.3).hit).toBe(false);
    expect(city.beyondBrokenRail(0.5, 2)).toBe(true);
    expect(city.beyondBrokenRail(-0.5, 2)).toBe(false);
    for (const piece of broken) city.mendRail(piece.id);
    expect(city.collideCircle(0, 2, 0.3).hit).toBe(true);
    expect(city.beyondBrokenRail(0.5, 2)).toBe(false);
  });
});
