import { describe, test, expect } from 'bun:test';
import {
  packageRoads,
  effectiveRoads,
  streetChange,
  type Street,
} from '../../src/build/road-source';
import { roadGraph, snapRoad, bakeEndpoints, pickRoad } from '../../src/build/road-graph';
import { findIssues, zoneProblem, roadHits } from '../../src/build/issues';
import { bounds } from '../../src/build/polygon';
import { rectQuad, type Pt } from '../../src/build/geometry';
import { EMPTY_SESSION, parseEdits, serialize, Session } from '../../src/build/session';
import { readApplied, sessionDiff, originalQuad } from '../../src/build/applied';
import { SessionStore } from '../../src/build/session-store';
import { DRIVE } from './cb-b0-harness';
import type { DriveSurface } from '../../src/drive/drive';

const way = (id: string, pts: Pt[], name = ''): Street => ({ id, kind: 'residential', pts, name });
const main = way(
  'osm/1',
  [
    [0, 0],
    [50, 0],
    [100, 0],
  ],
  'Садова',
);
const next = way(
  'osm/2',
  [
    [50, 0],
    [50, 90],
  ],
  'Садова',
);
const frame = { x0: 0, z0: 0, size: 500 };
const drive: DriveSurface = {
  ...DRIVE,
  roadIds: ['osm/1', 'osm/2'],
  roads: [
    ['residential', main.pts.map(p => [...p])],
    ['residential', next.pts.map(p => [...p])],
  ],
  streets: [
    [
      'Садова',
      [
        [0, 0],
        [100, 0],
      ],
    ],
    ['Садова', next.pts.map(p => [...p])],
  ],
};

describe('B2 road identity and street policies', () => {
  test('street names use simplified endpoints and ids stay on raw rows', () => {
    expect(packageRoads(drive, null)).toEqual([main, next]);
    const damaged = structuredClone(drive);
    damaged.roads![0] = ['residential', [[0, 0]]];
    expect(packageRoads(damaged, null)).toEqual([next]);
    for (const roadIds of [['osm/2'], ['osm/2', 'osm/2'], ['osm/+2', null]])
      expect(packageRoads({ ...drive, roadIds }, null).map(r => r.id)).toEqual([null, null]);
    expect(
      packageRoads({ ...drive, roadIds: undefined }, '67195eb756bbccc4').every(r => r.id === null),
    ).toBe(true);
  });
  test('a whole street is one history step and patches only the chosen fields', () => {
    const s = new Session();
    s.setPlan({ roads: [{ id: 'osm/2', kind: 'tertiary' }] });
    const ids = ['osm/1', 'osm/2'];
    s.setPlan({ roads: streetChange(s.value.roads!, ids, { surface: 'road_gravel' }) });
    expect(s.value.roads).toEqual([
      { id: 'osm/1', surface: 'road_gravel' },
      { id: 'osm/2', kind: 'tertiary', surface: 'road_gravel' },
    ]);
    expect(effectiveRoads([main, next], s.value.roads!)[1]?.kind).toBe('tertiary');
    s.undo();
    expect(s.value.roads).toEqual([{ id: 'osm/2', kind: 'tertiary' }]);
    expect(effectiveRoads([main, next], streetChange(s.value.roads!, ids, 'remove'))).toEqual([]);
  });
});

describe('B2 graph and geometry', () => {
  test('a decimal T-junction on a sloping road is connected in either direction', () => {
    // This point is exactly 30% along the mapped road. A cross product yields
    // a slightly negative parameter in binary floating point.
    const base = way('osm/164609412', [
      [757.4, 770.2],
      [588.9, 720.6],
    ]);
    const start: Pt = [639.45, 735.48];
    const end: Pt = [627, 705];
    for (const pts of [
      [start, end],
      [end, start],
    ]) {
      const g = roadGraph([base, way('r/1', pts)]);
      expect(g.disconnected).toBeEmpty();
      expect(g.nodes.filter(n => n.adjacent.size === 3)).toHaveLength(1);
    }
    const separated = way('r/1', [[639.45, 735.47], end]);
    expect(roadGraph([base, separated]).disconnected.has(1)).toBe(true);
  });
  test('a new road crosses and splits edges, an unmapped grade crossing does not', () => {
    const bridge = way('osm/3', [
      [10, -10],
      [10, 10],
    ]);
    const over = roadGraph([main, next, bridge]);
    expect(over.disconnected.has(2)).toBe(true);
    expect(over.deadEnds.length).toBe(5);
    const joined = roadGraph([main, next, { ...bridge, id: 'r/1' }]);
    expect(joined.disconnected.size).toBe(0);
    expect(joined.paths[0]).toHaveLength(4);
    expect(joined.nodes.some(n => n.adjacent.size === 4)).toBe(true);
    const island = roadGraph([
      main,
      next,
      way('r/2', [
        [40, 40],
        [30, 40],
      ]),
      way('r/3', [
        [30, 40],
        [10, 50],
      ]),
    ]);
    expect([...island.disconnected]).toEqual([2, 3]);
  });
  test('6 m snap wins over 15 degrees, Shift is free, the bake has a 4 m end snap', () => {
    const g = roadGraph([main, next]);
    expect(snapRoad([56, 0], [40, 2], g.nodes, false)).toEqual([50, 0]);
    expect(snapRoad([56, 0], [40, 2], g.nodes, true)).toEqual([56, 0]);
    const p = snapRoad([20, 6], [0, 0], g.nodes, false);
    expect(Math.atan2(p[1], p[0])).toBeCloseTo(Math.PI / 12, 9);
    expect(
      bakeEndpoints(
        [
          [4, 0],
          [25, 25],
        ],
        [main],
      ),
    ).toEqual([
      [0, 0],
      [25, 25],
    ]);
    expect(pickRoad([15, 3.4], [main])).toBe(main);
    expect(pickRoad([15, 3.6], [main])).toBeNull();
  });
  test('removing a connector flags the newly separated roads and ends, not prior map issues', () => {
    const drive: DriveSurface = {
      ...DRIVE,
      roads: [
        [
          'residential',
          [
            [0, 0],
            [20, 0],
            [40, 0],
            [60, 0],
          ],
        ],
        [
          'residential',
          [
            [60, 0],
            [100, 0],
          ],
        ],
        [
          'residential',
          [
            [100, 0],
            [140, 0],
          ],
        ],
        [
          'residential',
          [
            [500, 20],
            [500, 40],
          ],
        ],
      ],
      roadIds: ['osm/1', 'osm/2', 'osm/3', 'osm/4'],
    };
    const store = new SessionStore({
      drive,
      ids: ['osm/5', 'osm/6'],
      worldHash: 'hash',
      world: {},
    });
    const before = store.graph;
    store.session.setPlan({ roads: [{ id: 'osm/1', surface: 'road_dirt' }] });
    expect(store.graph).toBe(before);
    expect(store.plan.diagnostics.issues).toEqual([]);
    store.session.setPlan({ roads: [{ id: 'osm/2', remove: true }] });
    const { issues } = store.plan.diagnostics;
    expect(issues.filter(i => i.kind === 'disconnected').map(i => i.id)).toEqual(['osm/3']);
    expect(issues.filter(i => i.kind === 'dead-end').map(i => i.at)).toEqual([
      [60, 0],
      [100, 0],
    ]);
    store.session.undo();
    expect(store.plan.diagnostics.issues).toEqual([]);
  });
  test('house conflicts use the B1 widths; issues cover changed and added objects only', () => {
    const buildings = [rectQuad(10, 8.55, 0, 10, 10), rectQuad(30, 8, 0, 10, 10)].map(
      (quad, i) => ({ id: 'osm/' + (i + 5), quad, box: bounds(quad) }),
    );
    expect(roadHits(main.pts, main.kind, buildings).map(b => b.id)).toEqual(['osm/6']);
    const roads = [
      main,
      way('r/1', [
        [10, 0],
        [10, 20],
      ]),
      way('r/2', [
        [200, 300],
        [501, 300],
      ]),
    ];
    const found = findIssues({
      frame,
      footprints: buildings,
      roads,
      graph: roadGraph(roads),
      trees: [{ id: 't/1', op: 'add', x: 10, z: 15, kind: 'oak' }],
      changed: {
        ...EMPTY_SESSION,
        roads: roads.slice(1).map(r => ({ id: r.id!, kind: 'residential', pts: [...r.pts] })),
      },
    });
    expect([...found.conflicts.keys()]).toEqual(['osm/5']);
    for (const kind of [
      'disconnected',
      'dead-end',
      'building-road',
      'tree-road',
      'out-of-bounds',
    ] as const)
      expect(found.issues.map(i => i.kind)).toContain(kind);
    expect(
      zoneProblem(
        [
          [0, 0],
          [0, 10],
          [10, 10],
          [10, 0],
        ],
        [
          {
            id: 'z/1',
            kind: 'square',
            poly: [
              [9, 0],
              [20, 0],
              [20, 10],
              [9, 10],
            ],
          },
        ],
        'z/2',
        frame,
      )?.kind,
    ).toBe('zone-overlap');
  });
});

describe('B2 applied session', () => {
  test('optional file, absent file, malformed file and transport failure', async () => {
    const content = serialize(
      { ...EMPTY_SESSION, roads: [{ id: 'osm/1', remove: true }] },
      'original',
    );
    const reader = (body: string, status = 200) =>
      readApplied('/a/drive.json?v=2', (async (url: string) => {
        expect(url).toBe('/a/edits.applied.json?v=2');
        return new Response(body, { status });
      }) as unknown as typeof fetch);
    expect(await reader('', 404)).toEqual(EMPTY_SESSION);
    expect(await reader(content)).toEqual(parseEdits(content)!.session);
    await expect(reader('broken')).rejects.toThrow();
    await expect(reader('', 500)).rejects.toThrow();
  });
  test('the full file is retained but baked additions are counted and transformed only once', () => {
    const pts: Pt[] = [
      [120, 15],
      [155, 15],
    ];
    const applied = {
      ...EMPTY_SESSION,
      buildings: [{ id: 'osm/1', dx: 5 }],
      roads: [{ id: 'r/1', kind: 'residential' as const, pts }],
      added: [
        {
          id: 'edit/1',
          x: 200,
          z: 200,
          length: 10,
          width: 10,
          levels: 1,
          yaw: 0,
          wall: 'school_blue',
          roof: 'roof_red',
        },
      ],
    };
    const store = new SessionStore({
      world: {},
      worldHash: 'new',
      drive: {
        ...drive,
        roads: [...drive.roads!, ['residential', pts.map(p => [...p])]],
        roadIds: ['osm/1', 'osm/2', 'r/1'],
      },
      ids: ['osm/1', 'edit/1'],
      applied,
    });
    expect(store.unsaved).toBe(false);
    expect(store.stats().buildings).toBe(2);
    expect(store.roads).toHaveLength(3);
    expect(store.current()[0]).toEqual(store.baked[0]);
    expect(store.diff.changed.roads).toEqual([]);
    expect(store.diff.changed.added).toEqual([]);
    expect(JSON.parse(store.fileText()).roads).toHaveLength(1);
    store.session.setPlan({ roads: [] });
    expect(store.roads).toHaveLength(2);
    expect(store.diff.removed.roads).toEqual(applied.roads);
    store.session.undo();
    expect(store.unsaved).toBe(false);
    expect(originalQuad(store.baked[0]!, applied.buildings[0])).toEqual(store.base[0]!);
    const d = sessionDiff({ ...applied, buildings: [{ id: 'osm/1', dx: 10 }] }, applied);
    expect(d.changed.buildings[0]?.dx).toBe(10);
    expect(d.removed.buildings).toBeEmpty();
  });
});
