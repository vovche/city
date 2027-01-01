import { expect, test } from 'bun:test';
import { rowsOfOldFiles } from '../../../../app/src/render/forest/forest-data';
import { placeHash, type PlantRow } from '../../../../app/src/render/forest/plants';
import { readVegetation } from '../../../../app/src/render/forest/vegetation-file';
import { dropGuessed, packPlants } from '../kamianets/pack_plants.mjs';

const read = (rows: PlantRow[]) => readVegetation(packPlants(rows).buffer as ArrayBuffer, () => 7);
/** Turn and kind of a plant come out of its place, so this names the plant. */
const mark = ({ x, z, species, look }: PlantRow) => [placeHash(x, z, 1), species, look].join();

test('the game gets the plants it would make of trees.json itself', () => {
  const n = 40;
  const terrain = { x0: -400, z0: -400, cell: 20, n, heights: Array(n + 1).fill(Array(n + 1).fill(7)) };
  const trees = Array.from({ length: 600 }, (_, i) => [
    placeHash(i, 0, 1) * 780 - 390, 7, placeHash(i, 0, 2) * 780 - 390, 0.4 + placeHash(i, 0, 3), i % 6, 0,
  ]);
  const sites = { river: [0, 50], edge: [50, 100], belt: [100, 150], wood: [150, 400], region: 600 } as const;
  const house = [0, 0, 12, 0, 12, 9, 0, 9, 5, 0];
  const map = { terrain, buildings: [house], roads: [['road', [[-390, 40], [390, 40]]]] as [string, number[][]][] };
  const rows = rowsOfOldFiles({ world: '', trees: { species: [], trees, sites } }, map);
  expect(rows.length).toBeGreaterThan(trees.length); // the young trees of the woods
  const back = read(rows);
  expect(back.map(mark).sort()).toEqual(rows.map(mark).sort());
  const byMark = new Map(back.map(row => [mark(row), row]));
  for (const row of rows) {
    const got = byMark.get(mark(row))!;
    expect(Math.abs(got.x - row.x)).toBeLessThanOrEqual(0.1251);
    expect(Math.abs(got.z - row.z)).toBeLessThanOrEqual(0.1251);
    expect(Math.abs(got.height - row.height)).toBeLessThanOrEqual(0.1001);
    expect(got.y).toBe(7);
  }
});

test('dry leaves, edges of cells and an empty town', () => {
  const plant = { x: -32, y: 7, z: 32, height: 3, species: 18, look: 2 | 4 };
  expect(read([plant])).toMatchObject([{ species: 18, look: 2 | 4 }]);
  expect(read([])).toEqual([]);
  expect(() => packPlants([{ ...plant, height: 60 }])).toThrow('cannot hold');
});

test('a guessed tree leaves the floor of a model, a known one stays', () => {
  const ring = [[0, 0], [40, 0], [40, 40], [0, 40]];
  const rows = [{ x: 5, z: 5 }, { x: 20, z: 33 }, { x: -3, z: 5 }];
  expect(dropGuessed(rows, [[5, 0, 5, 1, 0, 0]], [ring])).toEqual([{ x: 5, z: 5 }, { x: -3, z: 5 }]);
});
