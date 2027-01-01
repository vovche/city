import { expect, test } from 'bun:test';
import { CHANNEL, EARTH } from '../../src/render/city/ground-map/cover-kinds';
import { readGrounds, readPlots } from '../../src/render/city/ground-map/plan-files';
import type { HouseRow, RoadRow } from '../../src/render/city/ground-map/plan-types';
import { createTownIndex, ROAD_REACH_M } from '../../src/render/city/ground-map/town-index';
import {
  PLAN_CELL_M,
  createYardPlanner,
  type PlannerInput,
} from '../../src/render/city/ground-map/yard-planner';

/** A house of 10 x 8 m, its long side along x. */
const house = (x: number, z: number): HouseRow => [
  ...[x - 5, z - 4, x + 5, z - 4, x + 5, z + 4, x - 5, z + 4],
  ...[0, 3],
];
const STREET: RoadRow = [
  'minor',
  [
    [0, 100],
    [250, 100],
  ],
];
const input = (over: Partial<PlannerInput> = {}): PlannerInput => ({
  buildings: [house(60, 118), house(90, 118), house(120, 118)],
  regionBuildings: [],
  roads: [STREET],
  regionRoads: [],
  fenced: new Set(),
  grounds: [],
  cars: [],
  ...over,
});

test('every house by the street gets a yard that opens to it', () => {
  const { plots, patches } = createYardPlanner(input()).cell(0, 0);
  expect(plots.map(p => p.house).sort()).toEqual([0, 1, 2]);
  for (const plot of plots) {
    // b points away from the street, which runs at a smaller z.
    expect(plot.vz).toBeGreaterThan(0.99);
    expect(plot.front).toBeLessThan(-plot.halfB);
    expect(plot.back).toBeGreaterThan(plot.halfB + 10);
    expect(plot.left).toBeLessThan(-plot.halfS);
    expect(plot.right).toBeGreaterThan(plot.halfS);
  }
  const channels = new Set(patches.map(p => p.channel));
  expect(channels.has(CHANNEL.earth)).toBe(true);
  expect(channels.has(CHANNEL.bed)).toBe(true);
});

test('neighbours do not plough each other', () => {
  const { plots } = createYardPlanner(input()).cell(0, 0);
  const [a, b] = [...plots].sort((p, q) => p.x - q.x);
  const span = (p: typeof a) =>
    [p!.x + p!.left * p!.ux, p!.x + p!.right * p!.ux].sort((m, n) => m - n);
  expect(span(a)[1]!).toBeLessThanOrEqual(span(b)[0]! + 0.01);
});

test('road distance uses the asphalt edge, including ties and the ends of roads', () => {
  const road = (kind: string, z: number): RoadRow => [
    kind,
    [
      [-10, z],
      [10, z],
    ],
  ];
  const town = createTownIndex([], [road('service', 0), road('motorway', 22)]);
  expect(town.roadAt(0, 8)).toMatchObject({ road: 1, distance: 3 });
  expect(town.roadAt(0, 7)).toMatchObject({ road: 0, distance: 4 });
  expect(town.roadAt(13, 4)).toMatchObject({ road: 0, x: 10, z: 0, distance: 2 });
  expect(town.roadAt(0, -3 - ROAD_REACH_M)).toBeNull();
  const overlap = createTownIndex([], [road('service', 0), road('motorway', 3)]);
  expect(overlap.roadAt(0, 0)).toMatchObject({ road: 1, distance: -8 });
});

test('a short road behind either corner stops the fence on the first blocked metre', () => {
  for (const sign of [-1, 1]) {
    const side: RoadRow = [
      'minor',
      [
        [100 + sign * 16.7, 130],
        [100 + sign * 24, 130],
      ],
    ];
    const town = createYardPlanner(input({ buildings: [house(100, 118)], roads: [STREET, side] }));
    const [plot] = town.cell(0, 0).plots;
    expect(plot!.left).toBe(sign < 0 ? -13 : -17);
    expect(plot!.right).toBe(sign > 0 ? 13 : 17);
  }
});

test('the plan is the same whatever was asked before', () => {
  const far = [house(300, 118), house(330, 118)];
  const road: RoadRow = [
    'minor',
    [
      [0, 100],
      [500, 100],
    ],
  ];
  const make = () =>
    createYardPlanner(input({ buildings: [...input().buildings, ...far], roads: [road] }));
  const first = make();
  const straight = [first.cell(0, 0), first.cell(1, 0)];
  const second = make();
  const back = [second.cell(1, 0), second.cell(0, 0)].reverse();
  expect(back).toEqual(straight);
});

test('an area larger than a cell is known to every cell it touches, its trees only once', () => {
  const points = [-20, -20, 2.5 * PLAN_CELL_M, -20, 2.5 * PLAN_CELL_M, 60, -20, 60];
  const yard = createYardPlanner(input({ grounds: [{ kind: 'farmyard', points }] }));
  expect(yard.cell(2, 0).areas).toHaveLength(1);
  expect(yard.cell(2, 0).areas[0]).toBe(yard.cell(0, 0).areas[0]!);

  const orchard = createYardPlanner(input({ grounds: [{ kind: 'orchard', points }] }));
  const trees = [-1, 0, 1, 2]
    .flatMap(cx => [-1, 0].map(cz => orchard.cell(cx, cz)))
    .flatMap(cell => cell.spots.filter(s => s.kind === 'fruit_tree' && s.z < 60));
  expect(trees.length).toBeGreaterThan(500);
  expect(new Set(trees.map(t => `${t.x},${t.z}`)).size).toBe(trees.length);
});

test('no grass where a car is parked every night', () => {
  const { patches } = createYardPlanner(
    input({ buildings: [], cars: [[20, 30, 1, 0, 4.4, 1.8]] }),
  ).cell(0, 0);
  expect(patches).toHaveLength(1);
  expect(patches[0]).toMatchObject({ x: 20, z: 30, channel: CHANNEL.earth, kind: EARTH.gravelly });
});

test('plots of the package replace the planned ones', () => {
  const buildings = input().buildings;
  const file = {
    version: 1,
    plots: [
      // Garden to the side (uz, -ux) * side = +z, drive 8 m along u, gravel.
      [7, 60, 118, 1, 0, 12, 13, 14, 50, -1, 8, 1, 99],
      // No house stands there.
      [8, 200, 200, 1, 0, 12, 13, 14, 50, -1, 8, 1, 99],
      ['broken'],
    ],
  };
  const plots = readPlots(file, buildings);
  expect([...plots.keys()]).toEqual([0]);
  expect(plots.get(0)).toMatchObject({
    left: -12,
    right: 13,
    front: -14,
    back: 50,
    vz: 1,
    drive: 8,
    driveKind: 1,
  });
  const planned = createYardPlanner(input({ plots })).cell(0, 0).plots;
  expect(planned.map(p => p.house)).toEqual([0]);
  expect(readPlots(null, buildings).size).toBe(0);
});

test('a broken list of areas is no area', () => {
  expect(readGrounds({})).toEqual([]);
  expect(readGrounds([null, { kind: 'market' }, { kind: 'market', points: [0, 0] }])).toEqual([]);
});

test('the railing of a bridge gets no bare strip where the town asks for it', () => {
  // A piece of the railing of the Strimka Lan bridge, 45 m over the ground.
  const rail = [60, 118, 62.5, 118, 62.5, 118.2, 60, 118.2, 44.4, 46.1];
  const cell = (more: Partial<PlannerInput>) =>
    createYardPlanner(input({ buildings: [rail, house(90, 118)], ...more })).cell(0, 0);
  const under = ({ patches }: ReturnType<typeof cell>) =>
    patches.filter(p => Math.hypot(p.x - 61, p.z - 118) < 4).length;
  expect(under(cell({}))).toBeGreaterThan(0);
  expect(cell({ skipRails: false })).toEqual(cell({}));
  const clean = cell({ skipRails: true });
  expect(under(clean)).toBe(0);
  expect(clean.patches.length).toBeGreaterThan(0);
});
