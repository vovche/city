import { describe, expect, test } from 'bun:test';
import { createCityCollision } from '../../src/drive/city-collision';
import { blocksPeople, type FenceThing } from '../../src/drive/fences';
import { findExitPlacement } from '../../src/drive/onfoot';

const flat = { x0: -100, z0: -100, cell: 100, n: 2, heights: new Array(9).fill(0) };
/** A village fence along z at x = 0. */
const surface = { terrain: flat, buildings: [], regionFences: [[0, -10, 0, 10]] };

/** A plot fence panel along z at x = 5, as the destruction knows it. */
const panel: FenceThing = {
  kind: 'fence',
  box: { cx: 5, cz: 0, ux: 0, uz: 1, vx: -1, vz: 0, hu: 3, hv: 0.06 },
  minY: 0,
  maxY: 1.5,
};
const source =
  (things: FenceThing[]) =>
  (_x: number, _z: number, _reach: number, visit: (thing: FenceThing) => void) =>
    things.forEach(visit);

describe('fences', () => {
  test('stop whoever walks, not the eye', () => {
    const city = createCityCollision(surface);
    city.setThings(source([panel]));
    expect(city.collideCircle(0.1, 0, 0.3).hit).toBe(true);
    expect(city.collideCircle(5.1, 0, 0.3).hit).toBe(true);
    expect(city.fenced(5.1, 0, 0.3)).toBe(true);
    // Sight and cameras: a village fence as before, plot panels not at all.
    expect(city.collideCircle(5.1, 0, 0.3, undefined, true).hit).toBe(false);
  });

  test('a car is held only by a village fence without a drawn panel', () => {
    const city = createCityCollision(surface);
    expect(city.collideCar(0.5, 0, 1, true).hit).toBe(true);
    city.setThings(source([{ ...panel, box: { ...panel.box, cx: 0 } }]));
    expect(city.collideCar(0.5, 0, 1, true).hit).toBe(false);
    expect(city.collideCircle(0.1, 0, 0.3).hit).toBe(true);
  });

  test('a broken panel is a gap until it stands again', () => {
    const city = createCityCollision(surface);
    const gap = { ...panel.box, cx: 0, hu: 1.5 };
    city.openGap('fence:a', gap);
    expect(city.collideCircle(0.1, 0, 0.3).hit).toBe(false);
    expect(city.collideCircle(0.1, 6, 0.3).hit).toBe(true);
    city.closeGap('fence:a');
    expect(city.collideCircle(0.1, 0, 0.3).hit).toBe(true);
  });

  test('closed gates block, benches and poles do not', () => {
    expect(blocksPeople({ ...panel, kind: 'masonry' })).toBe(true);
    expect(blocksPeople({ ...panel, kind: 'bench', maxY: 1.3 })).toBe(true);
    expect(blocksPeople({ ...panel, kind: 'bench', maxY: 0.8 })).toBe(false);
    expect(blocksPeople({ ...panel, kind: 'sign' })).toBe(false);
  });

  test('nobody gets out of a car through a fence', () => {
    const city = createCityCollision({ terrain: flat, buildings: [] });
    // Right beside the driver door of a car that heads to -z.
    city.setThings(source([{ ...panel, box: { ...panel.box, cx: -1.1, hu: 6 } }]));
    const exit = findExitPlacement(city, null, {
      x: 0,
      z: 0,
      yaw: 0,
      halfLength: 2.2,
      halfWidth: 0.9,
    });
    expect(exit!.x).toBeGreaterThan(0);
  });
});
