// Buildings with ways over and under them: walls of one height, galleries, floors over a hill.
import { describe, expect, test } from 'bun:test';
import { createCityCollision, type CollisionSurface } from '../../src/drive/city-collision';
import { createCityWalker } from '../../src/drive/onfoot';
import { createWaterField } from '../../src/drive/water-field';
import { isGroundSurface } from '../../src/drive/surface-arrays';
import { lookRule } from '../../src/render/city/look-rules';

const surface = (extra: Partial<CollisionSurface>, slope = 0): CollisionSurface => ({
  terrain: {
    x0: -20,
    z0: -20,
    cell: 10,
    n: 4,
    heights: Array.from({ length: 5 }, () => [0, 1, 2, 3, 4].map(k => k * slope)),
  },
  buildings: [],
  ...extra,
});
/** A wall across the way north, from 5 to 8 m. */
const WALL = [-5, -1, 5, -1, 5, 1, -5, 1, 5, 8];
const north = (z: number, y: number, collision: ReturnType<typeof createCityCollision>) => {
  const walker = createCityWalker(collision, createWaterField(), (_x, _z, limit = Infinity) =>
    limit >= y ? y : 0,
  );
  walker.place(0, z, 0, y);
  for (let i = 0; i < 240; i++)
    walker.step({ seq: i, buttons: 0, yaw: 0, pitch: 0, forward: 1, strafe: 0 }, 1 / 60);
  return walker.get();
};

describe('walls that begin and end at a height', () => {
  const high = createCityCollision(surface({ buildings: [[...WALL, 1]] }));
  test('one walks under and over them, not through', () => {
    expect(north(6, 0, high).z).toBeLessThan(-1);
    expect(north(6, 8, high).z).toBeLessThan(-1);
    expect(north(6, 6, high).z).toBeGreaterThan(1);
  });
  test('ordinary rows stop at every height, and so does a query without one', () => {
    const plain = createCityCollision(surface({ buildings: [WALL] }));
    expect(north(6, 0, plain).z).toBeGreaterThan(1);
    expect(high.collideCircle(0, 0, 0.3).hit).toBe(true);
  });
});

describe('floors and galleries', () => {
  test('a floor over a steep hill does not slide the walker', () => {
    const hill = createCityCollision(surface({}, 12));
    const walker = createCityWalker(hill, createWaterField(), () => 60);
    walker.place(0, 0, 0);
    for (let i = 0; i < 120; i++)
      walker.step({ seq: i, buttons: 0, yaw: 0, pitch: 0, forward: 0, strafe: 0 }, 1 / 60);
    expect(Math.abs(walker.get().x)).toBeLessThan(0.01);
  });
  test('the edge of a high gallery does not tilt it', () => {
    const gallery = createCityCollision(surface({ bridges: [[1, 0, -10, 6, 0, 10, 6]] }));
    const walker = createCityWalker(gallery, createWaterField(), () => 6);
    walker.place(1.2, 0, 0, 6);
    for (let i = 0; i < 120; i++)
      walker.step({ seq: i, buttons: 0, yaw: 0, pitch: 0, forward: 0, strafe: 0 }, 1 / 60);
    expect(walker.get().x).toBeCloseTo(1.2, 2);
    expect(walker.get().y).toBeGreaterThan(5.9);
  });
  test('floors of models are ground and look like their surface', () => {
    expect(isGroundSurface('floor_stone_rubble__8b8575')).toBe(true);
    expect(isGroundSurface('stone_rubble__8b8575')).toBe(false);
    expect(lookRule({ name: 'floor_stone_rubble__8b8575', image: null } as never).surface).toBe(
      'cobble_field',
    );
  });
});
