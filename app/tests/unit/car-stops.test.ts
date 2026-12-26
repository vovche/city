import { expect, test } from 'bun:test';
import { createCityCollision } from '../../src/drive/city-collision';

test('a car stop blocks a car and lets a walker through', () => {
  const collision = createCityCollision({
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
    buildings: [],
    carStops: [[-0.3, -3, 0.3, -3, 0.3, 3, -0.3, 3, 0, 1]],
  });
  expect(collision.collideCar(-0.8, 0, 1).hit).toBe(true);
  expect(collision.collideCircle(-0.1, 0, 0.35).hit).toBe(false);
});
