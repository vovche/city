import { describe, expect, test } from 'bun:test';
import { Session, parseEdits, serialize, type Pt } from '../../src/build/session';
import { planId, type RoadEdit, type ZoneEdit } from '../../src/build/plan';
import { polygonArea, polygonProblem, polygonsOverlap, triangulate } from '../../src/build/polygon';
import { describeSession } from '../../src/build/review';
import { computeStats } from '../../src/build/stats';

const poly: Pt[] = [
  [0, 0],
  [20, 0],
  [20, 5],
  [5, 5],
  [5, 20],
  [0, 20],
];
const square = (x: number, z: number): Pt[] => [
  [x, z],
  [x + 5, z],
  [x + 5, z + 5],
  [x, z + 5],
];
const road: RoadEdit = {
  id: 'r/100000',
  kind: 'residential',
  pts: [
    [0, 0],
    [10, 20],
  ],
  surface: 'road_minor',
  name: 'Провулок',
  fences: { fence_wood: 1, fence_mesh: 0 },
};
const zone: ZoneEdit = { id: 'z/1', kind: 'park', poly };
const base = { format: 'bell-okhtyrka.edits', version: 2, base: { worldHash: 'demo' } };
const read = (extra: Record<string, unknown>) => parseEdits(JSON.stringify({ ...base, ...extra }));

describe('B2 polygon geometry', () => {
  test('concave and clockwise rings use only the covered area', () => {
    for (const ring of [poly, [...poly].reverse()]) {
      expect(polygonArea(ring)).toBe(175);
      expect(polygonProblem(ring)).toBeNull();
      expect(triangulate(ring).reduce((s, t) => s + polygonArea(t), 0)).toBe(175);
      expect(polygonsOverlap(ring, square(5, 5))).toBe(false);
      expect(polygonsOverlap(ring, square(4, 5))).toBe(true);
      expect(polygonsOverlap(ring, [...ring].reverse())).toBe(true);
    }
  });
  test('touching at a side or a corner is legal, containment and narrow crossings are not', () => {
    const a = square(0, 0);
    expect(polygonsOverlap(a, square(0, 5))).toBe(false);
    expect(polygonsOverlap(a, square(-5, -5))).toBe(false);
    expect(polygonsOverlap(a, square(4.99, 0))).toBe(true);
    expect(
      polygonsOverlap(a, [
        [-1, 1],
        [6, 1],
        [6, 2],
        [-1, 2],
      ]),
    ).toBe(true);
    expect(
      polygonsOverlap(a, [
        [1, 1],
        [2, 1],
        [2, 2],
      ]),
    ).toBe(true);
  });
  test('area limits are inclusive, self-touches and backtracking are invalid', () => {
    expect(polygonProblem(square(0, 0))).toBeNull();
    expect(
      polygonProblem([
        [0, 0],
        [1000, 0],
        [1000, 1000],
        [0, 1000],
      ]),
    ).toBeNull();
    for (const p of [
      [
        [0, 0],
        [1001, 0],
        [1001, 1000],
        [0, 1000],
      ],
      [
        [0, 0],
        [10, 10],
        [0, 10],
        [10, 0],
      ],
      [
        [0, 0],
        [10, 0],
        [5, 0],
        [10, 10],
        [0, 10],
      ],
      [
        [0, 0],
        [10, 0],
        [10, 10],
        [5, 0],
        [0, 10],
      ],
      [
        [0, 0],
        [2, 0],
        [0, 2],
      ],
    ] as const)
      expect(polygonProblem(p)).toBeTruthy();
  });
});

describe('B2 full v2 session', () => {
  test('all operations survive import, description, canonical export and history', () => {
    const parsed = read({
      roads: [
        road,
        { id: 'osm/98', remove: true },
        { id: 'osm/-1', fences: { fence_concrete: 1 }, kind: 'tertiary' },
      ],
      zones: [zone, { id: 'z/9', kind: 'none', poly: square(5, 5) }],
      trees: [
        { id: 't/2', op: 'clear', poly },
        { id: 't/1', op: 'scatter', poly, kind: 'linden', perHa: 15 },
      ],
      buildings: [{ id: 'infill/9823784234567891234567890', dx: 7 }],
    })!;
    expect(parsed.worldHash).toBe('demo');
    const s = new Session(parsed.session);
    const text = serialize(s.value, 'demo');
    const file = JSON.parse(text);
    expect(file.version).toBe(2);
    expect(file.roads[2]).toEqual(road);
    expect(file.trees.map((t: { op: string }) => t.op)).toEqual(['scatter', 'clear']);
    expect(file.buildings[0].id).toBe('infill/9823784234567891234567890');
    expect(serialize(parseEdits(text)!.session, 'demo')).toBe(text);
    expect(describeSession(s.value)).toHaveLength(8);
    expect(computeStats(5, s.value, 3).changes).toBe(8);
    expect(s.nextTreeId()).toBe('t/3');
    s.setPlan({ roads: [], zones: [] });
    expect(s.value.roads?.length ?? 0).toBe(0);
    expect(s.undo()).toBe(true);
    expect(serialize(s.value, 'demo')).toBe(text);
    expect(s.redo()).toBe(true);
    expect(JSON.parse(serialize(s.value, 'demo')).trees).toHaveLength(2);
  });
  test('an empty v1 overlay stays byte-identical across add, undo and redo', () => {
    const s = new Session();
    const old = serialize(s.value, 'w');
    s.setPlan({ roads: [road] });
    expect(JSON.parse(serialize(s.value, 'w')).version).toBe(2);
    s.undo();
    expect(serialize(s.value, 'w')).toBe(old);
    s.redo();
    s.setPlan({ roads: [] });
    expect(serialize(s.value, 'w')).toBe(old);
  });
  test('lowest free canonical id, including exhaustion', () => {
    expect(planId('r', [{ id: 'r/1' }, { id: 'r/3' }, { id: 'osm/2' }])).toBe('r/2');
    const full = Array.from({ length: 100000 }, (_, i) => ({ id: 'z/' + (i + 1) }));
    expect(planId('z', full)).toBeNull();
    full.pop();
    expect(planId('z', full)).toBe('z/100000');
  });
  test('rejects the entire invalid v2 file, never truncates a mixed session', () => {
    for (const r of [
      { ...road, id: 'r/0001' },
      { ...road, id: 'r/100001' },
      { ...road, id: 'r/0' },
      { ...road, id: 'r/١' },
      { ...road, kind: 'primary' },
      { ...road, name: 'a'.repeat(81) },
      { ...road, surface: null },
      { ...road, fences: { fence_mesh: 0 } },
      { ...road, fences: { fence_green: 1 } },
      {
        ...road,
        pts: [
          [0, 0],
          [0, 0.999],
        ],
      },
      {
        ...road,
        pts: [
          [0, 0, 0],
          [1, 1],
        ],
      },
      { id: 'osm/4', remove: true, kind: 'service' },
      { id: 'osm/+1', remove: true },
      { id: 'osm/8' },
    ])
      expect(read({ zones: [zone], roads: [r] })).toBeNull();
    for (const extra of [
      { zones: [zone, { ...zone, id: 'z/2' }] },
      { zones: [{ ...zone, kind: 'private', plot: 31 }] },
      {
        zones: [
          {
            ...zone,
            poly: [
              [1, 1],
              [10, 10],
              [0, 5],
              [10, 0],
            ],
          },
        ],
      },
      { roads: [road, road] },
      { version: 1, roads: [] },
      { roads: null },
      { trees: [{ id: 't/1', op: 'clear', kind: 'birch', poly }] },
      { trees: [{ id: 't/1', op: 'scatter', kind: 'birch', poly, perHa: 401 }] },
      { buildings: [{ id: 'osm/1', remove: true, dx: 0 }] },
      { other: [] },
    ])
      expect(read(extra)).toBeNull();
    expect(parseEdits(JSON.stringify(base).replace('"version":2', '"version":2.0'))).toBeNull();
    expect(
      parseEdits(JSON.stringify(base).replace('"version":2', '"version":2,"v\\u0065rsion":2')),
    ).toBeNull();
  });
});
