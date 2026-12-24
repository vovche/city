import { describe, expect, test } from 'bun:test';
import {
  aimSunView,
  boxInSunView,
  createSunView,
  type SunView,
  type Vec3,
} from '../../src/render/sun/sun-view';
import { sunMapGrowth } from '../../src/render/sun/sun-shadows';

const SIZE = { radiusM: 100, mapSize: 1000 };
const AFTERNOON = { x: 10, y: 9.5, z: 8 };

/** Place of a world point on the map: x, y in -1..1, z the depth along the beams. */
function project(view: SunView, p: Vec3) {
  const m = view.matrix;
  const row = (r: number) => m[r]! * p.x + m[r + 4]! * p.y + m[r + 8]! * p.z + m[r + 12]!;
  return { x: row(0), y: row(1), z: row(2) };
}

describe('sun shadow map geometry', () => {
  test('a point and everything above it on its sunbeam fall on one texel, the higher one nearer', () => {
    const view = aimSunView(createSunView(), { x: 50, y: 3, z: -20 }, AFTERNOON, SIZE);
    const ground = project(view, { x: 60, y: 3, z: -25 });
    const above = project(view, { x: 60 + 10, y: 3 + 9.5, z: -25 + 8 });
    expect(above.x).toBeCloseTo(ground.x, 5);
    expect(above.y).toBeCloseTo(ground.y, 5);
    expect(above.z).toBeLessThan(ground.z);
  });

  test('flat ground within the radius is on the map for a high, a low and an overhead sun', () => {
    for (const sun of [AFTERNOON, { x: 10, y: 4.3, z: 8 }, { x: 0, y: 1, z: 0 }]) {
      const view = aimSunView(createSunView(), { x: 0, y: 0, z: 0 }, sun, SIZE);
      for (let a = 0; a < 6.28; a += 0.4) {
        const p = project(view, { x: 98 * Math.cos(a), y: 0, z: 98 * Math.sin(a) });
        for (const v of [p.x, p.y, p.z]) expect(Math.abs(v)).toBeLessThanOrEqual(1.001);
      }
    }
  });

  test('moving the centre shifts the picture by whole texels, so standing shadows do not crawl', () => {
    const house = { x: 12.3, y: 6, z: 4.5 };
    const a = project(aimSunView(createSunView(), { x: 0, y: 0, z: 0 }, AFTERNOON, SIZE), house);
    const b = project(
      aimSunView(createSunView(), { x: 7.77, y: 0.2, z: -3.1 }, AFTERNOON, SIZE),
      house,
    );
    for (const axis of ['x', 'y'] as const) {
      const texels = ((a[axis] - b[axis]) / 2) * SIZE.mapSize;
      expect(Math.abs(texels - Math.round(texels))).toBeLessThan(0.02);
    }
  });

  test('boxes that cannot shade the covered ground are left out', () => {
    const view = aimSunView(createSunView(), { x: 0, y: 0, z: 0 }, AFTERNOON, SIZE);
    const box = (x: number, z: number, h: number): [Vec3, Vec3] => [
      { x: x - 5, y: 0, z: z - 5 },
      { x: x + 5, y: h, z: z + 5 },
    ];
    expect(boxInSunView(view, ...box(0, 0, 10))).toBe(true);
    expect(boxInSunView(view, ...box(300, -300, 10))).toBe(false);
    // A tall block just outside on the sunny side still throws its shadow in.
    expect(boxInSunView(view, ...box(85, 68, 40))).toBe(true);
  });

  test('the map reaches further when the viewer flies', () => {
    expect([2, 59, 61, 121, 900].map(sunMapGrowth)).toEqual([1, 1, 2, 4, 4]);
  });
});
