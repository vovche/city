import { describe, expect, test } from 'bun:test';
import {
  computeStats,
  formatCount,
  formatKm,
  polylineLengthM,
  roadsLengthKm,
} from '../../src/build/stats';
import type { EditSession } from '../../src/build/session';

const session = (over: Partial<EditSession>): EditSession => ({
  buildings: [],
  added: [],
  fences: [],
  trees: [],
  ...over,
});
const added = (id: string) => ({
  id,
  x: 0,
  z: 0,
  yaw: 0,
  length: 10,
  width: 8,
  levels: 1,
  wall: 'house_brick_red',
  roof: 'roof_red',
});

describe('CB-B0 stats', () => {
  test('building count: package, minus removed, plus added', () => {
    const s = session({
      buildings: [
        { id: 'osm/1', remove: true },
        { id: 'osm/2', dx: 3 },
        { id: 'infill/7', remove: true },
      ],
      added: [added('edit/1'), added('edit/2')],
    });
    const stats = computeStats(10, s, 0);
    expect(stats.buildings).toBe(10 - 2 + 2);
    expect(stats.changes).toBe(3 + 2);
  });

  test('an empty session leaves the package numbers', () => {
    expect(computeStats(11391, session({}), 214.3)).toEqual({
      buildings: 11391,
      roadsKm: 214.3,
      changes: 0,
    });
  });

  test('changes count fences and trees too', () => {
    const s = session({
      fences: [
        {
          id: 'f/1',
          pts: [
            [0, 0],
            [1, 1],
          ],
          type: 'fence_wood',
          height: 1.3,
        },
      ],
      trees: [{ id: 't/1', op: 'add', x: 1, z: 1, kind: 'oak' }],
    });
    expect(computeStats(5, s, 0).changes).toBe(2);
  });

  test('road length: sum of the polyline segments in km', () => {
    expect(
      polylineLengthM([
        [0, 0],
        [3, 4],
      ]),
    ).toBe(5);
    expect(polylineLengthM([[0, 0]])).toBe(0);
    const roads = [
      {
        pts: [
          [0, 0],
          [60, 0],
          [60, 80],
        ] as const,
      },
      {
        pts: [
          [0, 0],
          [0, 1000],
        ] as const,
      },
    ];
    expect(roadsLengthKm(roads)).toBeCloseTo((60 + 80 + 1000) / 1000, 9);
    expect(roadsLengthKm([])).toBe(0);
  });

  test('formatting', () => {
    expect(formatKm(214.25)).toMatch(/^214[.,][23]\d?$/);
    expect(formatCount(11391.4).replace(/\s/g, '')).toBe('11391');
  });
});
