// Walls and towers of landmark models are rows among the houses: they block, but have no yard.
import { expect, test } from 'bun:test';
import { bucketOf, groundLevel } from '../../src/render/city/page-classify';
import { BUCKET } from '../../src/render/city/page-format';
import { lookRule } from '../../src/render/city/look-rules';
import type { HouseRow, RoadRow } from '../../src/render/city/ground-map/plan-types';
import { createYardPlanner } from '../../src/render/city/ground-map/yard-planner';
import { planYardTrees } from '../../src/render/yard-trees';

const STREET: RoadRow = [
  'residential',
  [
    [0, 100],
    [250, 100],
  ],
];
/** 40 x 12 m and 11 m high: as a house it would be a block of flats. */
const box = (...more: number[]): HouseRow => [
  100,
  120,
  140,
  120,
  140,
  132,
  100,
  132,
  0,
  11,
  ...more,
];

const plan = (row: HouseRow) =>
  createYardPlanner({
    buildings: [row],
    regionBuildings: [],
    roads: [STREET],
    regionRoads: [],
    fenced: new Set<number>(),
    grounds: [],
    cars: [],
  }).cell(0, 0);
const trees = (row: HouseRow) =>
  planYardTrees({
    terrain: {
      x0: 0,
      z0: 0,
      cell: 250,
      n: 1,
      heights: [
        [0, 0],
        [0, 0],
      ],
    },
    buildings: [row],
    roads: [STREET],
  } as unknown as Parameters<typeof planYardTrees>[0]);

test('a block of flats gets a yard, a wall of the same size gets none', () => {
  expect(plan(box()).spots.length).toBeGreaterThan(0);
  expect(trees(box()).length).toBeGreaterThan(0);
  const wall = plan(box(1));
  expect([wall.spots.length, wall.patches.length, wall.plots.length]).toEqual([0, 0, 0]);
  expect(trees(box(1))).toEqual([]);
});

test('nothing grows on the floor of a model, and its stones follow the map', () => {
  const floor = 'floor_stone_rubble__848074';
  expect(groundLevel(floor)).toBe(-1);
  expect(bucketOf(floor)).toBe(BUCKET.solid);
  const look = (name: string) => lookRule({ name, image: null } as never);
  expect(look(floor).ownUv).toBe(false);
  expect(look('stone_rubble__848074').ownUv).toBe(true);
  // The same stone is masonry in a wall and a trodden court under one's feet.
  expect(look('far_stone_rubble__848074').surface).toBe('stone_rubble');
  expect(look(floor).surface).toBe('cobble_field');
});
