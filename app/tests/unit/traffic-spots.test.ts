import { expect, test } from 'bun:test';
import { buildTrafficGraph } from '../../src/traffic/traffic-graph';
import { POOL_RADIUS_M } from '../../src/traffic/traffic-pool';
import { roadSampleAt } from '../../src/traffic/traffic-roads';
import { createTrafficSpots, weightedIndex } from '../../src/traffic/traffic-spots';

const way = (kind: string, ...points: [number, number][]) => [kind, points];

test('traffic spot weights stay in road order across cells, corners and repeated visits', () => {
  const graph = buildTrafficGraph({
    roads: [
      way('primary', [-1480, -230], [-13, 190], [580, 120], [1460, -930]),
      way('residential', [-800, 115], [780, 44]),
      way('secondary', [420, -1200], [-13, 190], [-540, -500]),
      way('living_street', [-43, 190], [-13, 190], [21, 174]),
    ],
    regionRoads: [way('tertiary', [1200, 0], [-1480, -230])],
  });
  const spots = createTrafficSpots(graph, POOL_RADIUS_M);
  const all = graph.edges.flatMap((edge, index) => {
    const count = Math.max(1, Math.round(edge.length / 30));
    const weight = (edge.carsPerKm * edge.length) / count / 1000;
    return Array.from({ length: count }, (_, i) => {
      const along = Math.min(
        edge.length - edge.trimEnd,
        Math.max(edge.trimStart, ((i + 0.5) / count) * edge.length),
      );
      return { ...roadSampleAt(edge, along), index, along, weight };
    });
  });
  for (const capacity of [0, 4, all.length]) {
    const indices = new Int32Array(capacity);
    const sums = new Float64Array(capacity);
    for (let x = -1800; x <= 1800; x += 73) {
      const z = Math.sin(x / 870) * 270;
      const count = spots.near(x, z, indices, sums);
      let expected = 0;
      let total = 0;
      for (const [i, spot] of all.entries()) {
        if (expected >= capacity) break;
        if ((spot.x - x) ** 2 + (spot.z - z) ** 2 > POOL_RADIUS_M ** 2) continue;
        total += spot.weight;
        expect(indices[expected]).toBe(i);
        expect(sums[expected++]).toBe(total);
        expect(spots.edges[i]).toBe(spot.index);
        expect(spots.distance[i]).toBe(spot.along);
        expect(spots.x[i]).toBe(spot.x);
        expect(spots.z[i]).toBe(spot.z);
      }
      expect(count).toBe(expected);
    }
    expect(spots.near(100_000, -100_000, indices, sums)).toBe(0);
  }
});

test('spots exactly on the population radius count, even across a cell boundary', () => {
  const graph = buildTrafficGraph({ roads: [way('primary', [-45, -1e-14], [45, -1e-14])] });
  const spots = createTrafficSpots(graph, POOL_RADIUS_M);
  const indices = new Int32Array(3);
  const sums = new Float64Array(3);
  expect(spots.near(0, POOL_RADIUS_M, indices, sums)).toBe(1);
  expect(indices[0]).toBe(1);
  expect(spots.near(0, POOL_RADIUS_M + 0.001, indices, sums)).toBe(0);
});

test('draws use the first weight above the draw and ignore stale slots', () => {
  const sums = [0.25, 0.5, 0.5, 1, 0, 0, 0, 0];
  const buffer = Float64Array.from(sums);
  for (const draw of [0, 0.24999, 0.25, 0.5, 0.99]) {
    const expected = sums.findIndex(sum => sum > draw);
    expect(weightedIndex(sums.slice(0, 4), draw)).toBe(expected);
    expect(weightedIndex(buffer, draw, 4)).toBe(expected);
  }
});
