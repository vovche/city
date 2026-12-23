import { describe, expect, test } from 'bun:test';
import { planYardTrees } from '../../src/render/yard-trees';

const terrain = {
  x0: -500,
  z0: -500,
  cell: 100,
  n: 10,
  heights: Array.from({ length: 11 }, () => Array(11).fill(12)),
};
const house = (cx: number, cz: number, hw: number, hd: number) => [
  cx - hw,
  cz - hd,
  cx + hw,
  cz - hd,
  cx + hw,
  cz + hd,
  cx - hw,
  cz + hd,
  4,
  5,
];

describe('yard tree planner', () => {
  const buildings = [
    ...Array.from({ length: 40 }, (_, i) => house((i % 8) * 30, Math.floor(i / 8) * 30 + 40, 5, 4)),
    house(-150, -150, 40, 6),
  ];
  const roads: [string, number[][]][] = [
    [
      'residential',
      [
        [-200, 20],
        [300, 20],
      ],
    ],
  ];
  const rows = planYardTrees({ terrain, buildings, roads });

  test('plants trees beside houses and along blocks, on the DEM, deterministically', () => {
    expect(rows.length).toBeGreaterThan(30);
    for (const r of rows) expect(r[1]).toBeCloseTo(12, 6);
    expect(planYardTrees({ terrain, buildings, roads })).toEqual(rows);
    expect(rows.some(r => Math.abs(r[0] + 150) < 45 && Math.abs(r[2] + 150) < 20)).toBe(true);
  });

  test('never inside a building or on the road', () => {
    for (const r of rows) {
      for (const b of buildings) {
        const inside = r[0] > b[0]! && r[0] < b[2]! && r[2] > b[1]! && r[2] < b[5]!;
        expect(inside).toBe(false);
      }
      expect(Math.abs(r[2] - 20)).toBeGreaterThan(5.5);
    }
  });

  test('trees keep their spacing from each other and from existing ones', () => {
    const existing = [[30, 12, 30, 1, 1, 0]] as [number, number, number, number, number, number][];
    const spaced = planYardTrees({ terrain, buildings, roads, existing });
    for (let i = 0; i < spaced.length; i++) {
      expect(Math.hypot(spaced[i]![0] - 30, spaced[i]![2] - 30)).toBeGreaterThanOrEqual(4.5);
      for (let j = i + 1; j < spaced.length; j++) {
        expect(
          Math.hypot(spaced[i]![0] - spaced[j]![0], spaced[i]![2] - spaced[j]![2]),
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
