import { expect, test } from 'bun:test';
import { buildSidewalkNetwork, isSidewalkPoint } from '../../src/render/pedestrian-network';
import { isOnCarriageway, type PedestrianSurface } from '../../src/render/pedestrian-surface';

const empty: PedestrianSurface = {
  spawn: { x: 0, z: 0, yaw: 0 },
  terrain: { x0: 0, z0: 0, cell: 1, n: 0, heights: [] },
  buildings: [],
};

test('repeated local sidewalk probes skip distant roads after construction', () => {
  const network = buildSidewalkNetwork({
    ...empty,
    roads: Array.from({ length: 128 }, (_, i): [string, number[][]] => [
      'track',
      [
        [10000 + i, 0],
        [10000 + i, 20],
      ],
    ]),
    regionRoads: [
      [
        'residential',
        [
          [0, 0],
          [20, 0],
        ],
      ],
    ],
  });
  expect(network.carriageways).toHaveLength(129);
  let reads = 0;
  for (const road of network.carriageways.slice(0, -1)) {
    const ax = road.ax;
    Object.defineProperty(road, 'ax', {
      get() {
        reads++;
        return ax;
      },
    });
  }
  for (let x = 0; x <= 20; x++) {
    expect(isSidewalkPoint(network, x, 3)).toBe(false);
    expect(isSidewalkPoint(network, x, 3.01)).toBe(true);
  }
  expect(reads).toBe(0);
});

test('matches full scan at signed cell edges, intersections, round caps and overflow roads', () => {
  const network = buildSidewalkNetwork({
    ...empty,
    roads: [
      [
        'track',
        [
          [-126, -128],
          [126, -128],
        ],
      ],
      [
        'service',
        [
          [0, -200],
          [0, 130],
        ],
        { widthM: 10 },
      ],
      [
        'primary',
        [
          [128, 128],
          [128, 128],
        ],
      ],
      [
        'secondary',
        [
          [-160, 160],
          [-96, 96],
        ],
        { lanes: 4 },
      ],
      [
        'track',
        [
          [1e20, 0],
          [1e20, 100],
        ],
      ],
    ],
    regionRoads: [
      [
        'residential',
        [
          [-1e9, 500],
          [1e9, 500],
        ],
      ],
    ],
  });
  expect(network.carriageways).toHaveLength(6);
  const coords = [-1e9, -128, -126, 0, 126, 128, 500, 1e9, 1e20].flatMap(v =>
    [-8.4, -5, -3, -2, -0.001, 0, 0.001, 2, 3, 5, 8.4].map(d => v + d),
  );
  coords.push(NaN, Infinity, -Infinity);
  for (const x of coords)
    for (const z of coords) {
      expect(isSidewalkPoint(network, x, z)).toBe(!isOnCarriageway(network.carriageways, x, z));
    }
});

test('empty and hand-built networks still consult live ground only off roads', () => {
  const network = buildSidewalkNetwork(empty);
  let calls = 0;
  const ground = () => ++calls === 2;
  expect(isSidewalkPoint(network, 0, 0, ground)).toBe(false);
  expect(isSidewalkPoint(network, 0, 0, ground)).toBe(true);
  const manual = {
    paths: [],
    buildingX: network.buildingX,
    buildingZ: network.buildingZ,
    carriageways: [{ ax: 0, az: 0, bx: 10, bz: 0, kind: 'track', halfWidth: 2 }],
  };
  expect(isSidewalkPoint(manual, 0, 0, ground)).toBe(false);
  expect(calls).toBe(2);
});

test('nonfinite derived width retains the full scan result', () => {
  const network = buildSidewalkNetwork({
    ...empty,
    roads: [
      [
        'track',
        [
          [0, 0],
          [10, 0],
        ],
        { lanes: Number.MAX_VALUE },
      ],
    ],
  });
  expect(isSidewalkPoint(network, 1e6, 1e6)).toBe(false);
});
