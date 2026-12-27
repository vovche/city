import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { alignBuildingRows } from '../../src/build/building-rows';

test('editor keeps the pinned building order and addresses, including unselectable rails', () => {
  const read = (file: string) =>
    JSON.parse(readFileSync(`${import.meta.dir}/../../public/okhtyrka/${file}.json`, 'utf8'));
  const world = read('world');
  const { buildings } = read('drive');
  const rows = alignBuildingRows(world, buildings)!;
  const count = world.buildingIds.length;
  expect(rows.ids).toHaveLength(buildings.length);
  expect(rows.ids.slice(0, count)).toEqual(world.buildingIds);
  expect(rows.ids.slice(count).every(id => id === null)).toBe(true);
  const addresses = rows.world.buildingAddresses as (string | null)[];
  expect(addresses).toHaveLength(buildings.length);
  expect(addresses.slice(0, count)).toEqual(world.buildingAddresses);
  expect(addresses.slice(count).every(a => a === null)).toBe(true);
  expect(alignBuildingRows(world, [...buildings, buildings[0]])).toBeNull();
});

test('other packages must have one id slot per collider', () => {
  const world = { buildingIds: ['osm/1'], buildingAddresses: [null] };
  expect(alignBuildingRows(world, [[]])?.world).toBe(world);
  expect(alignBuildingRows(world, [[], []])).toBeNull();
  expect(alignBuildingRows(world, [])).toBeNull();
});
