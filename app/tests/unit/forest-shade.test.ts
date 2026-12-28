import { expect, test } from 'bun:test';
import { CROWN_MAP_SIZE, shadePlants } from '../../src/render/forest/crown-map';
import { sortPlants } from '../../src/render/forest/plants';
import { SPECIES_NUMBER } from '../../src/render/forest/species';

// One metre per pixel and one tall crown at each end of the row.
const frame = { x0: 0, z0: 0, width: CROWN_MAP_SIZE };
const map = new Uint8Array(CROWN_MAP_SIZE ** 2);
const z = 64;
map[z * CROWN_MAP_SIZE] = 125;
map[(z + 1) * CROWN_MAP_SIZE - 1] = 100;
const tree = (x: number) =>
  sortPlants([{ x, z, y: 0, height: 10, species: SPECIES_NUMBER.oak, look: 1 }]);

test('a tree outside the map sees a crown on the last step toward the sun', () => {
  const west = tree(-59);
  shadePlants(west, map, frame, [1, 0, 0]);
  expect(west.shade[0]).toBe(100);
  const east = tree(CROWN_MAP_SIZE + 58);
  shadePlants(east, map, frame, [-1, 0, 0]);
  expect(east.shade[0]).toBe(80);
  const farther = tree(-60);
  shadePlants(farther, map, frame, [1, 0, 0]);
  expect(farther.shade[0]).toBe(0);
});

test('trees beyond every crown still follow the sun below the horizon', () => {
  const outside = tree(-200);
  shadePlants(outside, map, frame, [1, -0.25, 0]);
  expect(outside.shade[0]).toBe(59);
  expect(outside.open[0]).toBe(255);
  outside.open.fill(0);
  shadePlants(outside, map, frame, [0, 1, 0]);
  expect(outside.shade[0]).toBe(0);
  expect(outside.open[0]).toBe(255);
});

test('looking at neighbouring crowns is independent of the sun direction', () => {
  const near = tree(-6.5);
  shadePlants(near, map, frame, [-1, 0, 0]);
  const open = near.open[0]!;
  expect(open).toBeLessThan(255);
  expect(near.shade[0]).toBe(0);
  shadePlants(near, map, frame, [1, 0, 0]);
  expect(near.open[0]).toBe(open);
  expect(near.shade[0]).toBe(100);
});
