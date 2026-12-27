import { expect, test } from 'bun:test';
import { wayArrow } from '../../src/ui/way-arrow';
import { minimapOffset } from '../../src/ui/waypoint';

const car = { x: 100, z: 50, yaw: 0 };
const target = { x: 130, z: 10, label: 'Мітка' };

test('nearby waypoint uses map scale, distant waypoint stays on the rim at the same bearing', () => {
  expect(minimapOffset(target, car, 2, 120)).toEqual({ x: 60, y: -80 });
  expect(minimapOffset(target, car, 2, 50)).toEqual({ x: 30, y: -40 });
  expect(minimapOffset({ ...target, ...car }, car, 2, 50)).toEqual({ x: 0, y: 0 });
});

test('the minimap follows the car heading while the HUD arrow follows the camera', () => {
  const east = { ...car, yaw: -Math.PI / 2 };
  const offset = minimapOffset(target, east, 1, 120);
  expect(offset.x).toBeCloseTo(-40);
  expect(offset.y).toBeCloseTo(-30);
  expect(wayArrow(car, { x: 0, z: -1 }, target)).toBe('↗ 50 м');
  expect(wayArrow(car, { x: 1, z: 0 }, target)).toBe('↖ 50 м');
  expect(wayArrow(target, { x: 1, z: 0 }, target)).toBe('поруч');
});
