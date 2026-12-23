import { describe, expect, test } from 'bun:test';
import type { Pt } from '../../src/build/geometry';
import { roadGraph } from '../../src/build/road-graph';
import type { Street } from '../../src/build/road-source';
import {
  DEAD_END_TONE,
  glyphLength,
  laneOffset,
  previewTimeScale,
  TrafficPreview,
  type TrafficView,
} from '../../src/build/traffic-preview';
import {
  buildTrafficNetwork,
  EDGE_TONE,
  matchingTrafficEdge,
  previewSpeed,
  type TrafficNetwork,
} from '../../src/build/traffic-preview-graph';

const street = (id: string, kind: string, pts: Pt[]): Street => ({ id, kind, pts, name: '' });
// A T: an east-west street with a stem to the south and a footway north from the junction.
const BASE: Street[] = [
  street('osm/1', 'residential', [
    [-300, 0],
    [0, 0],
    [300, 0],
  ]),
  street('osm/2', 'tertiary', [
    [0, 0],
    [0, -200],
  ]),
  street('osm/3', 'footway', [
    [0, 0],
    [0, 200],
  ]),
];
const SPUR = street('r/1', 'service', [
  [300, 0],
  [300, 150],
]);
const ISLAND = street('r/2', 'residential', [
  [900, 900],
  [1100, 900],
]);
const VIEW: TrafficView = { x: 0, z: 0, radius: 400 };

function run(sim: TrafficPreview, frames: number, dt = 0.05, view = VIEW): void {
  for (let i = 0; i < frames; i++) sim.update(dt, view);
}
const degree = (net: TrafficNetwork, node: number) => net.outStart[node + 1]! - net.outStart[node]!;

// Independent coordinate identity, so a graph with renumbered nodes must retain the same direction.
function edgeKey(net: TrafficNetwork, e: number): string {
  const point = (i: number) => Math.round(net.ax[i]! * 1000) + ',' + Math.round(net.az[i]! * 1000);
  return point(e) + '>' + point(e ^ 1);
}

describe('B4 traffic network', () => {
  test('shares the road index and remaps directed segments across node reordering and removal', () => {
    const before = buildTrafficNetwork([...BASE, SPUR]);
    const reversed = [...BASE].reverse().map(r => ({ ...r, pts: [...r.pts].reverse() }));
    const roads = [ISLAND, ...reversed, ...BASE];
    const graph = roadGraph(roads);
    const after = buildTrafficNetwork(roads, { graph });
    expect(after.nodeByPosition).toBeDefined();
    expect(after.nodeByPosition).toBe(graph.nodeByPosition);
    expect(after.nodeByPosition.size).toBe(graph.nodes.length);
    expect(after.edgeCount).toBe(8); // repeated ways don't duplicate traffic
    for (let e = 0; e < before.edgeCount; e++) {
      const key = edgeKey(before, e);
      const moved = matchingTrafficEdge(before, e, after);
      if (key.includes('300000,150000')) expect(moved).toBe(-1);
      else {
        expect(moved).toBeGreaterThanOrEqual(0);
        expect(edgeKey(after, moved)).toBe(key);
      }
    }
    // Endpoints still exist after a split, but there is no direct edge between them.
    const cut = street('r/3', 'residential', [
      [100, -50],
      [100, 50],
    ]);
    const split = buildTrafficNetwork([...BASE, cut]);
    const east = before.ax.findIndex((x, e) => x === 0 && before.ax[e ^ 1] === 300);
    expect(east).toBeGreaterThanOrEqual(0);
    expect(matchingTrafficEdge(before, east, split)).toBe(-1);
    expect(matchingTrafficEdge(before, east ^ 1, split)).toBe(-1);
  });
  test('keeps drivable classes only and counts T-junctions and dead ends', () => {
    expect(previewSpeed('footway')).toBe(0);
    expect(previewSpeed('primary_link')).toBe(previewSpeed('primary'));
    const net = buildTrafficNetwork(BASE);
    expect(net.edgeCount).toBe(6);
    expect(net.junctions).toBe(1);
    expect(net.deadEnds).toBe(3);
    expect(net.totalLengthM).toBeCloseTo(800, 6);
    for (let e = 0; e < net.edgeCount; e++) {
      expect(net.tone[e]).toBe(EDGE_TONE.base);
      expect(net.to[e ^ 1]).toBe(net.from[e]!);
      expect(matchingTrafficEdge(net, e, net)).toBe(e);
    }
  });

  test('marks new streets changed, cut-off ones isolated, and splits a crossing', () => {
    const cross = street('r/3', 'residential', [
      [100, -50],
      [100, 50],
    ]);
    const roads = [...BASE, SPUR, ISLAND, cross];
    const net = buildTrafficNetwork(roads, { graph: roadGraph(roads) });
    const tones = new Map<string, number>();
    for (let e = 0; e < net.edgeCount; e += 2) tones.set(edgeKey(net, e), net.tone[e]!);
    expect(tones.get('300000,0>300000,150000')).toBe(EDGE_TONE.changed);
    expect(tones.get('900000,900000>1100000,900000')).toBe(EDGE_TONE.isolated);
    // The crossing splits osm/1 at x = 100 into a four-way junction.
    expect(net.junctions).toBe(2);
    expect(net.edgeCount).toBe(2 * (3 + 1 + 1 + 2 + 1));
    const kept = buildTrafficNetwork(roads, { changed: [] });
    const spur = kept.from.findIndex((_, e) => edgeKey(kept, e) === '300000,0>300000,150000');
    expect(spur).toBeGreaterThanOrEqual(0);
    expect(kept.tone[spur]).toBe(EDGE_TONE.base);
  });
});

describe('B4 traffic motion', () => {
  test('is deterministic and never allocates cars past the pool', () => {
    const a = new TrafficPreview(64, 60),
      b = new TrafficPreview(64, 60);
    a.setNetwork(BASE);
    b.setNetwork(BASE);
    run(a, 300);
    run(b, 300);
    expect(a.activeCount).toBeGreaterThan(20);
    expect(a.activeCount).toBeLessThanOrEqual(64);
    expect(JSON.stringify(a.cars)).toBe(JSON.stringify(b.cars));
  });

  test('takes both branches of the T and U-turns only at dead ends', () => {
    const sim = new TrafficPreview(48, 60);
    sim.setNetwork([...BASE, SPUR]);
    const net = sim.network!;
    const visited = new Set<number>();
    let uTurns = 0,
      marked = 0;
    const prev = sim.cars.map(c => c.edge);
    for (let f = 0; f < 2000; f++) {
      sim.update(0.05, VIEW);
      sim.cars.forEach((car, i) => {
        if (!car.active) return;
        visited.add(car.edge);
        if (car.tone === DEAD_END_TONE) marked++;
        if (car.prev >= 0 && car.edge !== prev[i] && car.edge === (car.prev ^ 1)) {
          uTurns++;
          expect(degree(net, net.from[car.edge]!)).toBe(1);
        }
        prev[i] = car.edge;
      });
    }
    expect(visited.size).toBe(net.edgeCount);
    expect(uTurns).toBeGreaterThan(0);
    expect(marked).toBeGreaterThan(0);
  });

  test('moves continuously through turns and U-turns', () => {
    const sim = new TrafficPreview(32, 60);
    sim.setNetwork(BASE);
    const dt = 0.05;
    run(sim, 1);
    let last = sim.cars.map(c => [c.x, c.z, c.age]);
    let worst = 0;
    for (let f = 0; f < 1500; f++) {
      sim.update(dt, VIEW);
      sim.cars.forEach((car, i) => {
        const [x, z, age] = last[i]!;
        if (car.active && car.age > age!)
          worst = Math.max(worst, Math.hypot(car.x - x!, car.z - z!));
      });
      last = sim.cars.map(c => [c.x, c.z, c.age]);
    }
    // 13 m/s × 1.15 × 0.05 s plus the lane swing of a U-turn.
    expect(worst).toBeGreaterThan(0.2);
    expect(worst).toBeLessThan(1.3);
  });

  test('follows an edit and its undo, keeping cars on surviving segments', () => {
    const sim = new TrafficPreview(64, 60);
    expect(sim.setNetwork(BASE)).toBe(true);
    expect(sim.setNetwork(BASE)).toBe(false);
    const edited = [...BASE, SPUR];
    sim.setNetwork(edited);
    run(sim, 600, 0.05, { x: 150, z: 50, radius: 400 });
    const onSpur = sim.cars.filter(
      c => c.active && c.tone !== DEAD_END_TONE && sim.network!.tone[c.edge] === EDGE_TONE.changed,
    );
    expect(onSpur.length).toBeGreaterThan(0);
    const before = new Map(
      sim.cars
        .filter(c => c.active && sim.network!.tone[c.edge] === EDGE_TONE.base)
        .map(c => [c, [edgeKey(sim.network!, c.edge), c.distance] as const]),
    );
    sim.setNetwork([...BASE]); // undo: a new array of the base streets
    for (const car of onSpur) expect(car.active).toBe(false);
    for (const [car, [key, distance]] of before) {
      expect(car.active).toBe(true);
      expect(edgeKey(sim.network!, car.edge)).toBe(key);
      expect(car.distance).toBe(distance);
    }
    run(sim, 200, 0.05, { x: 150, z: 50, radius: 400 });
    for (const car of sim.cars) if (car.active) expect(car.tone === EDGE_TONE.changed).toBe(false);
  });

  test('lives only around the view and scales with the street length in it', () => {
    const sim = new TrafficPreview(200, 30);
    sim.setNetwork(BASE);
    const near: TrafficView = { x: -250, z: 0, radius: 120 };
    run(sim, 100, 0.05, near);
    const count = sim.activeCount;
    expect(count).toBeGreaterThan(0);
    for (const car of sim.cars)
      if (car.active)
        expect(Math.hypot(car.x - near.x, car.z - near.z)).toBeLessThanOrEqual(
          near.radius * 1.15 + 1,
        );
    run(sim, 10, 0.05, { x: 0, z: 0, radius: 600 });
    expect(sim.activeCount).toBeGreaterThan(count);
    sim.update(0.05, { x: 5000, z: 5000, radius: 200 });
    expect(sim.activeCount).toBe(0);
  });

  test('clamps a stalled frame and ignores a bad dt or an empty network', () => {
    const sim = new TrafficPreview(16, 60);
    sim.setNetwork(BASE);
    run(sim, 1);
    const at = sim.cars.map(c => [c.x, c.z]);
    sim.update(Number.NaN, VIEW);
    sim.cars.forEach((c, i) => c.active && expect([c.x, c.z]).toEqual(at[i]!));
    sim.update(30, VIEW);
    sim.cars.forEach((c, i) => {
      if (c.active && c.age > 0)
        expect(Math.hypot(c.x - at[i]![0]!, c.z - at[i]![1]!)).toBeLessThan(8);
    });
    sim.setNetwork([]);
    sim.update(0.05, VIEW);
    expect(sim.activeCount).toBe(0);
  });

  test('glyph, lane and time scale grow with the view', () => {
    expect(glyphLength(100)).toBe(5);
    expect(glyphLength(2000)).toBeGreaterThan(glyphLength(500));
    expect(laneOffset(3000)).toBeGreaterThan(glyphLength(3000) / 4);
    expect(previewTimeScale(200)).toBe(1);
    expect(previewTimeScale(1e6)).toBe(8);
  });
});
