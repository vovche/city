import { expect, test } from 'bun:test';
import { CorridorRoute } from '../../src/app/corridor-navigation';
import { indexSettlements, insideCorridorPlace } from '../../src/app/corridor-places';

type Point = [number, number];
const box = (low: number, high: number): Point[] => [
  [low, low],
  [high, low],
  [high, high],
  [low, high],
  [low, low],
];

test('the ray test keeps holes, disconnected parts and half-open polygon edges', () => {
  const town = {
    name: 'A',
    x: 0,
    z: 0,
    radius: 5,
    boundary: [[box(-512, 512), box(-128, 128)], [box(2000, 2500)]],
  };
  const locator = indexSettlements([town]);
  for (const [x, z] of [
    [-512, -512],
    [-511, 200],
    [128, 127],
    [100, 128],
    [2150, 2130],
  ] as const) {
    expect(insideCorridorPlace(town, x, z)).toBe(true);
    expect(locator.nearest(x, z)).toBe('A');
  }
  for (const [x, z] of [
    [-128, -128],
    [0, 0],
    [512, 200],
    [0, 512],
    [1500, 1520],
  ] as const) {
    expect(insideCorridorPlace(town, x, z)).toBe(false);
    expect(locator.nearest(x, z)).toBeNull();
  }
});

test('overlapping names stay available to the compass and equal distances keep atlas order', () => {
  const near = { name: 'A', x: -40, z: -128, radius: 100 };
  const far = { name: 'B', x: 40, z: -128, radius: 100 };
  const locator = indexSettlements([near, far]);
  expect(locator.nearest(0, -128)).toBe('A');
  expect(locator.nearest(1, -128)).toBe('B');
  expect([...locator.namesAt(1, -128)]).toEqual(['A', 'B']);
  expect(locator.nearest(-100, -208)).toBe('A');
  expect(locator.nearest(-100, -208.01)).toBeNull();
  expect(locator.namesAt(1, 2000).size).toBe(0);
});

test('the incoming heading wins at a bend and at an equally close return segment', () => {
  const path = new CorridorRoute([
    [0, 0],
    [100, 0],
    [100, 0],
    [100, -50],
    [0, -50],
  ]);
  expect(path.at(-1)).toEqual(path.at(0));
  expect(path.at(500)).toEqual(path.at(250));
  expect(path.at(100).yaw).toBe(-Math.PI / 2);
  expect(path.at(100.001).yaw).toBeCloseTo(0);
  expect(path.nearest(100, 0)).toEqual(path.at(100));
  expect(path.nearest(30, -25)).toEqual({ ...path.at(30), distance: 25 });
});
