import { expect, test } from 'bun:test';
import { createBuildingLookup } from '../../src/drive/helicopter-buildings';
import { createHelicopterWorld, quadOfCorners } from '../../src/drive/helicopter-obstacles';

const groundAt = () => 0;

test('a clockwise regional footprint keeps the original row up to and after the first visit', () => {
  const row = [-70, -70, -70, -58, -58, -58, -58, -70, 2, 8.123456789];
  const surface = { buildings: [[]], regionBuildings: [row] };
  const world = createHelicopterWorld({ surface, groundAt });
  row.fill(0);
  surface.regionBuildings.length = 0;
  for (const x of [-65, -63]) {
    expect(world.roofAt(x, -65)).toEqual({ top: 8.123456789, flat: false });
    expect(world.floorAt(x, -63, 0, 10)).toEqual({ height: 8.123456789, kind: 'roof' });
    expect(world.push(x, -63, 0.3, 5).hit).toBe('wall');
    expect(world.roofAt(x, -65, 8)).toBeNull();
  }
});

test('each split part uses its own cells and shares the parent row height', () => {
  const west = [0, 0, 10, 0, 10, 10, 0, 10];
  const east = [100, 0, 110, 0, 110, 10, 100, 10];
  const surface = {
    buildings: [[...west, 0, 2]],
    regionBuildings: [[0, 0, 110, 0, 110, 10, 0, 10, 0, 7]],
    buildingParts: [
      [1, ...west],
      [1, ...east],
    ],
  };
  const world = createHelicopterWorld({ surface, groundAt });
  expect(world.roofAt(5, 5)?.top).toBe(7);
  expect(world.roofAt(5, 5, 4)?.top).toBe(2);
  expect(world.roofAt(55, 5)).toBeNull();
  expect(world.roofAt(105, 5)?.top).toBe(7);
  const lookup = createBuildingLookup(surface);
  const ids: number[] = [];
  lookup(105, 5, 0, block => ids.push(block.quad.minX));
  expect(ids).toEqual([100]);
});

test('crossing a cell boundary keeps the order and identity of repeated contacts', () => {
  const lookup = createBuildingLookup({
    buildings: [
      [60, 10, 69, 10, 69, 20, 60, 20, 0, 4],
      [50, 10, 75, 10, 75, 20, 50, 20, 0, 6],
    ],
  });
  const heights: number[] = [];
  const shapes = new Set<object>();
  for (let pass = 0; pass < 2; pass++) {
    lookup(64, 15, 1, block => {
      heights.push(block.top);
      shapes.add(block);
    });
  }
  expect(heights).toEqual([4, 6, 4, 6, 4, 6, 4, 6]);
  expect(shapes.size).toBe(2);
});

test('invalid ordinary footprints are ignored and invalid parts fall back to the full building', () => {
  const invalid = [
    [0, 0, 1, 0],
    [0, 0, 10, 0, 1, 1, 0, 10],
    [0, 0, 10, 0, NaN, 10, 0, 10],
    [0, 0, 10, 0, 10, 0, 0, 0],
  ];
  for (const corners of invalid) expect(quadOfCorners(corners)).toBeNull();
  const surface = {
    buildings: [[0, 0, 10, 0, 10, 10, 0, 10, 0, 5], ...invalid.map(corners => [...corners, 0, 7])],
    buildingParts: invalid.map(corners => [0, ...corners]),
  };
  const world = createHelicopterWorld({ surface, groundAt });
  expect(world.roofAt(0.5, 0.5)?.top).toBe(5);
  expect(world.push(11, 5, 0.25, 4).hit).toBeNull();
});
