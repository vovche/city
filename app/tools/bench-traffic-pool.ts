// From app, with the local map installed: bun tools/bench-traffic-pool.ts
// Run the same script against both revisions. For whole ticks see tools/check-traffic.ts.
import { createTrafficCar } from '../src/traffic/traffic-car';
import { buildTrafficGraph } from '../src/traffic/traffic-graph';
import { createTrafficPath, type TrafficSurface } from '../src/traffic/traffic-path';
import { createTrafficPool } from '../src/traffic/traffic-pool';
import { roadSampleAt, type TrafficPoint } from '../src/traffic/traffic-roads';

const data: TrafficSurface = await Bun.file('public/okhtyrka/drive.json').json();
const graph = buildTrafficGraph(data);
const FLEET_SIZE = 60;
const STEP_M = 60;
const MIN_MOVE_M = 45; // Exceeds the 40 m refresh threshold, even on bends.
const WARMUP = 3;
const BATCHES = 9;
const views: TrafficPoint[] = [];

for (const road of graph.edges) {
  const count = Math.max(1, Math.round(road.length / STEP_M));
  for (let i = 0; i < count; i++) {
    const at = roadSampleAt(road, ((i + 0.5) * road.length) / count);
    const previous = views.at(-1);
    if (!previous || Math.hypot(previous.x - at.x, previous.z - at.z) >= MIN_MOVE_M) views.push(at);
  }
}
if (!views.length) throw Error('Empty traffic network');

function medianUs(count: number, run: (i: number) => void) {
  const samples = [];
  for (let batch = 0; batch < WARMUP + BATCHES; batch++) {
    const start = performance.now();
    for (let i = 0; i < count; i++) run(i);
    const ms = performance.now() - start;
    if (batch >= WARMUP) samples.push((ms * 1000) / count);
  }
  return samples.sort((a, b) => a - b)[BATCHES >> 1]!;
}

const setupUs = medianUs(4, () => {
  createTrafficPath(data, FLEET_SIZE);
});

// Measure the refresh alone, then the same refresh plus one available car so each
// weighted selection can be compared across builds without including vehicle motion.
const empty = createTrafficPool(graph, [], () => {});
const refreshUs = medianUs(views.length, i => empty.update(views[i]!, 0, 1 / 24, null));
const car = createTrafficCar(0, 0);
car.absent = true;
car.absentFor = Infinity;
let placements = 0;
let checksum = 0;
const pool = createTrafficPool(graph, [car], (_, edge, along, direction) => {
  placements++;
  checksum += edge + along * direction;
});
const pickUs = medianUs(views.length, i => pool.update(views[i]!, 1, 1 / 24, null));
if (!placements) throw Error('Expected to select traffic spots');
console.log(
  JSON.stringify({ views: views.length, setupUs, refreshUs, pickUs, placements, checksum }),
);
