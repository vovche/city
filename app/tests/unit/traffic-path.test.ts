import { describe, expect, test } from 'bun:test';
import {
  LANE_OFFSET_M,
  MAX_SPEED_MPS,
  MIN_SPEED_MPS,
  ROAD_LIFT_M,
  TRAFFIC_CAR_COUNT,
  VISIBLE_RADIUS_M,
  createTrafficPath,
  readRoads,
  roadSampleAt,
  surfaceHeightAt,
  terrainHeightAt,
  type TrafficSurface,
} from '../../src/traffic/traffic-path';

/** Flat 1 km cell grid; `n = 1` means every height query is the same. */
function terrain(): TrafficSurface['terrain'] {
  return {
    x0: 0,
    z0: 0,
    cell: 1000,
    n: 1,
    heights: [
      [0, 0],
      [0, 0],
    ],
  };
}

function surface(roads: unknown, grid = terrain()): TrafficSurface {
  return { terrain: grid, roads };
}

/** One straight residential way along +x. */
function straight(length: number): unknown {
  return [
    [
      'residential',
      [
        [0, 0],
        [length, 0],
      ],
    ],
  ];
}

describe('traffic path', () => {
  test('outer region terrain and roads join the city surface', () => {
    const inner: TrafficSurface['terrain'] = {
      x0: -1000,
      z0: -1000,
      cell: 2000,
      n: 1,
      heights: [
        [0, 0],
        [0, 0],
      ],
    };
    const region: TrafficSurface['terrain'] = {
      x0: -2000,
      z0: -2000,
      cell: 4000,
      n: 1,
      heights: [
        [50, 50],
        [50, 50],
      ],
    };
    expect(surfaceHeightAt(inner, region, 0, 0)).toBeCloseTo(0, 9);
    expect(surfaceHeightAt(inner, region, 1500, 0)).toBeCloseTo(50, 9);
    const path = createTrafficPath(
      {
        terrain: inner,
        regionTerrain: region,
        roads: straight(200),
        regionRoads: [
          [
            'primary',
            [
              [2000, 0],
              [2200, 0],
            ],
          ],
        ],
      },
      2,
    );
    expect(path.roads).toHaveLength(2);
    expect(path.cars).toHaveLength(2);
    expect(path.cars.some(car => car.road === 1)).toBe(true);
  });

  test('terrain height is bilinear and clamps to the grid', () => {
    const grid: TrafficSurface['terrain'] = {
      x0: 0,
      z0: 0,
      cell: 100,
      n: 2,
      heights: [
        [0, 10, 100],
        [20, 30, 200],
        [40, 50, 300],
      ],
    };
    expect(terrainHeightAt(grid, 50, 50)).toBeCloseTo(15, 9);
    expect(terrainHeightAt(grid, -100, -100)).toBeCloseTo(0, 9);
    expect(terrainHeightAt(grid, 5000, 5000)).toBeCloseTo(300, 9);
  });

  test('reads only well-formed roads and drops duplicate or unusable geometry', () => {
    const roads = readRoads([
      [
        'residential',
        [
          [0, 0],
          [0, 0],
          [100, 0],
        ],
      ],
      [
        'residential',
        [
          [0, 0],
          [10, 0],
        ],
      ],
      [
        'residential',
        [
          [0, 0],
          [0, 0],
        ],
      ],
      [
        'residential',
        [
          [0, 0],
          [50, Number.NaN],
          [100, 0],
        ],
      ],
      [
        42,
        [
          [0, 0],
          [100, 0],
        ],
      ],
      ['residential', 'not points'],
      null,
    ]);
    expect(roads).toHaveLength(2);
    expect(roads[0]!.points).toHaveLength(2);
    expect(roads[0]!.length).toBeCloseTo(100, 9);
    expect(roads[1]!.length).toBeCloseTo(100, 9);
  });

  test('road samples walk the polyline and clamp at both ends', () => {
    const road = readRoads([
      [
        'primary',
        [
          [0, 0],
          [100, 0],
          [100, 100],
        ],
      ],
    ])[0]!;
    expect(roadSampleAt(road, -10).x).toBeCloseTo(0, 9);
    expect(roadSampleAt(road, 40).x).toBeCloseTo(40, 9);
    expect(roadSampleAt(road, 40).fz).toBeCloseTo(0, 9);
    const corner = roadSampleAt(road, 150);
    expect(corner.x).toBeCloseTo(100, 9);
    expect(corner.z).toBeCloseTo(50, 9);
    expect(corner.fx).toBeCloseTo(0, 9);
    expect(corner.fz).toBeCloseTo(1, 9);
    expect(roadSampleAt(road, 9999).z).toBeCloseTo(100, 9);
  });

  test('cars drive in the right lane: +z for a way along +x', () => {
    const forward = createTrafficPath(surface(straight(5000)));
    expect(forward.cars).toHaveLength(TRAFFIC_CAR_COUNT);
    for (const car of forward.cars) expect(car.z).toBeCloseTo(LANE_OFFSET_M, 9);
    const backward = createTrafficPath(
      surface([
        [
          'residential',
          [
            [5000, 0],
            [0, 0],
          ],
        ],
      ]),
    );
    for (const car of backward.cars) expect(car.z).toBeCloseTo(-LANE_OFFSET_M, 9);
  });

  test('a visible car advances by speed × dt along a straight road', () => {
    const path = createTrafficPath(surface(straight(1_000_000)));
    const car = path.cars[0]!;
    const before = car.x;
    path.update(1, { x: car.x, z: car.z });
    expect(car.active).toBe(true);
    expect(car.x - before).toBeCloseTo(car.speed, 6);
    expect(car.y).toBeCloseTo(terrainHeightAt(terrain(), car.x, car.z) + ROAD_LIFT_M, 9);
  });

  test('speed stays in 9–14 m/s and the assignment is deterministic', () => {
    const roads = Array.from({ length: 120 }, (_, index) => [
      'residential',
      [
        [index * 1000, 0],
        [index * 1000 + 500, 0],
      ],
    ]);
    const first = createTrafficPath(surface(roads));
    const second = createTrafficPath(surface(roads));
    expect(first.cars.map(car => car.road)).toEqual(second.cars.map(car => car.road));
    expect(first.cars.map(car => car.distance)).toEqual(second.cars.map(car => car.distance));
    expect(new Set(first.cars.map(car => car.road)).size).toBe(TRAFFIC_CAR_COUNT);
    for (const car of first.cars) {
      expect(car.speed).toBeGreaterThanOrEqual(MIN_SPEED_MPS);
      expect(car.speed).toBeLessThanOrEqual(MAX_SPEED_MPS);
      expect(car.color).toBeGreaterThanOrEqual(0);
      expect(car.color).toBeLessThan(3);
    }
  });

  test('at the road end the car U-turns into the other lane instead of wrapping', () => {
    const path = createTrafficPath(surface(straight(100)));
    const car = path.cars[0]!;
    car.distance = 100 - car.speed * 0.5;
    path.update(1, { x: car.x, z: car.z });
    expect(car.distance).toBe(100);
    expect(car.turn).toBeGreaterThan(0);
    for (let i = 0; i < 600; i++) path.update(1 / 60, { x: car.x, z: car.z });
    expect(car.direction).toBe(-1);
    expect(car.distance).toBeLessThan(100);
    expect(car.z).toBeCloseTo(-LANE_OFFSET_M, 6);
  });

  test('cars beyond the visibility radius neither move nor draw', () => {
    const path = createTrafficPath(
      surface([
        [
          'residential',
          [
            [0, 0],
            [100_000, 0],
          ],
        ],
        [
          'residential',
          [
            [0, 100_000],
            [100_000, 100_000],
          ],
        ],
      ]),
    );
    const near = path.cars[0]!;
    const far = path.cars.find(car => car.road !== near.road);
    expect(far).toBeDefined();
    expect(Math.hypot(far!.x - near.x, far!.z - near.z)).toBeGreaterThan(VISIBLE_RADIUS_M);
    const before = { x: far!.x, z: far!.z, distance: far!.distance };
    path.update(1, { x: near.x, z: near.z });
    expect(near.active).toBe(true);
    expect(far!.active).toBe(false);
    expect(far!.x).toBe(before.x);
    expect(far!.z).toBe(before.z);
    expect(far!.distance).toBe(before.distance);
    // Driving closer wakes the car up without advancing it on the same frame.
    path.update(0, { x: before.x, z: before.z });
    expect(far!.active).toBe(true);
    expect(far!.distance).toBe(before.distance);
  });

  test('a package without roads produces no cars', () => {
    expect(createTrafficPath(surface([])).cars).toHaveLength(0);
    expect(createTrafficPath({ terrain: terrain() }).cars).toHaveLength(0);
    expect(
      createTrafficPath(
        surface([
          [
            'residential',
            [
              [0, 0],
              [1, 0],
            ],
          ],
        ]),
      ).cars,
    ).toHaveLength(0);
  });
});
