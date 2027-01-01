import { describe, expect, test } from 'bun:test';
import { ONE_WAY_IDS } from '../../src/traffic/street-facts';
import {
  buildTrafficGraph,
  LANE_OFFSET_M,
  shiftRoom,
  type TrafficGraph,
} from '../../src/traffic/traffic-graph';
import { createPen } from '../../src/traffic/traffic-pen';
import { RIBBON_STEP_M, Ribbon } from '../../src/traffic/traffic-ribbon';
import { createRoute, junctionAt } from '../../src/traffic/traffic-route';

type Row = [string, [number, number][]];
const graphOf = (roads: Row[], roadIds: string[] = []): TrafficGraph =>
  buildTrafficGraph({ roads, roadIds });

/** A main street along x with a side street going to +z in the middle. */
const T_CROSSING: Row[] = [
  [
    'primary',
    [
      [-200, 0],
      [0, 0],
      [200, 0],
    ],
  ],
  [
    'residential',
    [
      [0, 0],
      [0, 200],
    ],
  ],
];

describe('traffic graph', () => {
  test('a way is cut where another one meets it', () => {
    const { edges, nodes } = graphOf(T_CROSSING);
    expect(edges.map(edge => Math.round(edge.length))).toEqual([200, 200, 200]);
    expect(nodes.filter(node => node.junction)).toHaveLength(1);
    expect(edges[2]!.rank).toBeLessThan(edges[0]!.rank);
    // The side street stops before the carriageway of the main one.
    expect(edges[2]!.trimStart).toBeGreaterThan(edges[0]!.halfWidthM);
  });

  test('rounded nodes join at zero without aliasing distant roads', () => {
    const remoteZ = 2 ** 26 * 0.1;
    const way = (kind: string, ...points: Row[1]): Row => [kind, points];
    const { nodes, edges } = graphOf([
      way('primary', [-100, 0], [-0.04, 0], [0.1, 0], [100, 0]),
      way('residential', [0.04, 0], [0, 100]),
      way('residential', [0.1, 0], [0.1, -100]),
      way('tertiary', [0, remoteZ], [100, remoteZ]),
    ]);
    expect(edges).toHaveLength(6);
    expect(nodes.filter(node => node.junction).map(node => node.x)).toEqual([-0.04, 0.1]);
    expect(nodes[edges.at(-1)!.from]!.z).toBe(remoteZ);
  });

  test('foot paths are no streets, and short lonely ways are left out', () => {
    const lonely: Row = [
      'service',
      [
        [500, 0],
        [900, 0],
      ],
    ];
    const short: Row = [
      'residential',
      [
        [500, 500],
        [530, 500],
      ],
    ];
    expect(graphOf([lonely, short]).edges).toHaveLength(0);
  });

  test('a ring of one-way street is a roundabout with right of way', () => {
    const ring: Row = [
      'tertiary',
      [
        [20, 0],
        [0, 20],
        [-20, 0],
        [0, -20],
        [20, 0],
      ],
    ];
    const arm: Row = [
      'primary',
      [
        [20, 0],
        [220, 0],
      ],
    ];
    // Any id listed as one-way will do.
    const { edges } = graphOf([ring, arm], [[...ONE_WAY_IDS][0]!, 'osm/1']);
    const round = edges.filter(edge => edge.roundabout);
    expect(round.length).toBeGreaterThan(0);
    expect(Math.min(...round.map(edge => edge.rank))).toBeGreaterThan(
      edges.find(edge => edge.kind === 'primary')!.rank,
    );
  });

  test('the map names its one-way streets and the pieces of a ring cut into open ways', () => {
    const half = (sign: number): Row => [
      'tertiary',
      [
        [20 * sign, 0],
        [0, 20 * sign],
        [-20 * sign, 0],
      ],
    ];
    const arm: Row = [
      'primary',
      [
        [20, 0],
        [220, 0],
      ],
    ];
    const roads = [half(1), half(-1), arm];
    const roadIds = ['osm/1', 'osm/2', 'osm/3'];
    const kinds = (flow: object) =>
      buildTrafficGraph({ roads, roadIds, ...flow }).edges.map(e => [e.oneWay, e.roundabout]);
    const ring = ['osm/1', 'osm/2'];
    expect(kinds({ oneWay: ring, roundabouts: ring })).toEqual([
      [true, true],
      [true, true],
      [false, false],
    ]);
    expect(kinds({ oneWay: ['osm/3'] })).toEqual([
      [false, false],
      [false, false],
      [true, false],
    ]);
  });

  test('cars stay between the kerbs of a bridge narrower than its class', () => {
    const roads: Row[] = [
      [
        'secondary',
        [
          [0, 0],
          [200, 0],
        ],
      ],
    ];
    const source = { roads, roadIds: ['osm/1'] };
    const minibus = 2.332 / 2;
    const [usual] = buildTrafficGraph(source).edges;
    expect(usual!.laneM).toBe(LANE_OFFSET_M);
    for (const half of [2.5, 3, 3.2, 3.5]) {
      const [bridge] = buildTrafficGraph({ ...source, carriageways: { 'osm/1': half } }).edges;
      expect(bridge!.laneM + minibus).toBeLessThan(half);
      expect(bridge!.laneM + shiftRoom(bridge!) + 0.95).toBeLessThanOrEqual(half);
    }
  });

  test('a map without a list, Okhtyrka, keeps exactly its known one-way streets', () => {
    const roadIds = [...ONE_WAY_IDS, 'osm/1'];
    const roads = roadIds.map((_, i): Row => [
      'primary',
      [
        [0, i * 50],
        [200, i * 50],
      ],
    ]);
    const oneWay = graphOf(roads, roadIds).edges.map(edge => edge.oneWay);
    expect(oneWay).toEqual(roadIds.map(id => ONE_WAY_IDS.has(id)));
    expect(graphOf(roads, roadIds).edges.some(edge => edge.roundabout)).toBe(false);
  });

  test('junctions without room for a waiting car between them share the right of way', () => {
    const side = (x: number, z: number): Row => [
      'residential',
      [
        [x, 0],
        [x, z],
      ],
    ];
    const main = (x: number): Row => [
      'residential',
      [
        [-200, 0],
        [0, 0],
        [x, 0],
        [400, 0],
      ],
    ];
    const zones = (x: number): number =>
      new Set(
        graphOf([main(x), side(0, 200), side(x, -200)])
          .nodes.filter(node => node.junction)
          .map(node => node.zone),
      ).size;
    expect(zones(12)).toBe(1);
    expect(zones(80)).toBe(2);
  });

  test('a dead-end street is quiet, a street that leads on is not', () => {
    const block: Row = [
      'residential',
      [
        [0, 0],
        [0, 100],
        [100, 100],
        [100, 0],
        [0, 0],
      ],
    ];
    const twig: Row = [
      'residential',
      [
        [100, 100],
        [300, 100],
      ],
    ];
    const { edges } = graphOf([block, twig]);
    expect(edges.filter(edge => edge.quiet).map(edge => Math.round(edge.length))).toEqual([200]);
  });

  test('only a wide street leaves room to drive round a standing car', () => {
    expect(shiftRoom({ halfWidthM: 9, laneM: 2.2 })).toBeGreaterThan(2);
    expect(shiftRoom({ halfWidthM: 3.5, laneM: 1.9 })).toBeLessThan(1);
  });
});

describe('the way a car drives', () => {
  const drive = (graph: TrafficGraph, edge: number, seed: number, points: number) => {
    const pen = createPen(graph);
    const route = createRoute(seed);
    const ribbon = new Ribbon();
    pen.place(route, ribbon, edge, 100, 1, 0);
    const way = [];
    for (let k = 0; k < points; k++) {
      while (ribbon.end <= k) pen.extend(route, ribbon);
      way.push({ x: ribbon.x(k), z: ribbon.z(k), hx: ribbon.hx(k), hz: ribbon.hz(k) });
    }
    return { way, route, ribbon };
  };

  test('is smooth through a turn: even steps and no kink', () => {
    const graph = graphOf(T_CROSSING);
    for (let seed = 1; seed < 12; seed++) {
      const { way } = drive(graph, 2, seed * 977, 160);
      for (let k = 1; k < way.length; k++) {
        const a = way[k - 1]!;
        const b = way[k]!;
        expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeLessThan(RIBBON_STEP_M * 1.02);
        // Turning 1.5 m further never swings the car by more than about 50 degrees.
        expect(a.hx * b.hx + a.hz * b.hz).toBeGreaterThan(0.62);
      }
    }
  });

  test('takes every exit sooner or later, and announces the turns', () => {
    const graph = graphOf(T_CROSSING);
    const signals = new Set<number>();
    for (let seed = 1; seed < 40; seed++) {
      const pen = createPen(graph);
      const route = createRoute(seed * 7919);
      const ribbon = new Ribbon();
      pen.place(route, ribbon, 2, 40, -1, 0);
      expect(route.junctionEnd).toBe(1);
      signals.add(junctionAt(route, 0).signal);
    }
    // From the side street one can only turn left or right.
    expect([...signals].sort()).toEqual([-1, 1]);
  });

  test('slows down in time for the turn', () => {
    const { ribbon } = drive(graphOf(T_CROSSING), 2, 5, 1);
    let limit = 0;
    for (let k = ribbon.first; k < ribbon.end; k++) {
      const speed = ribbon.limitAt(k * RIBBON_STEP_M);
      if (k > ribbon.first) expect(limit * limit - speed * speed).toBeLessThan(2 * 4 * 1.5);
      limit = speed;
    }
  });
});
