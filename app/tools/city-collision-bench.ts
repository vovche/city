// bun tools/city-collision-bench.ts (in app/, after map:pull).
// Replay the walking, junction and speed shots with the local map and no renderer.
// Add --moving to populate the local traffic pool and feed each vehicle sweep to the crowd.
// Compare medians on the same machine and check the number of contacts and the checksums.
import { cityShot, COURSE } from '../src/benchmark/course';
import {
  createCityCollision,
  createNearProbe,
  type WalkingVehicle,
} from '../src/drive/city-collision';
import { movesForImpact, type MovingBody } from '../src/drive/impact-geometry';
import { ENTER_DISTANCE_M } from '../src/drive/city-enter';
import type { PedestrianSurface } from '../src/render/pedestrian-network';
import { createPedestrianSim } from '../src/render/pedestrian-sim';
import { createTrafficPath } from '../src/traffic/traffic-path';

const MAP = import.meta.dir + '/../public/okhtyrka/';
const STEP_S = 1 / 60;
const RUNS = 7;
const TRAFFIC = 60;
const MOVING = process.argv.includes('--moving');
const BENCHMARK_SEED = 62891;
const surface: PedestrianSurface = await Bun.file(MAP + 'drive.json').json();
const { chunks }: { chunks: Parameters<typeof createNearProbe>[0] } = await Bun.file(
  MAP + 'chunks.json',
).json();
const near = createNearProbe(chunks, new Map(chunks.map(c => [c.id, 'near'])));
const city = createCityCollision(surface, near);
const options = { roomSeed: BENCHMARK_SEED };
const traffic = createTrafficPath(surface, TRAFFIC, options);
// Use identical traffic poses across runs. Only update() and the query loops are timed.
const frames: {
  eye: ReturnType<typeof cityShot>;
  cars: WalkingVehicle[];
  moving?: MovingBody[];
}[] = [];
for (const [id, , seconds] of COURSE) {
  if (id !== 'walk' && id !== 'junction' && id !== 'speed') continue;
  for (let f = 0; f < seconds / STEP_S; f++) {
    const eye = cityShot(id, f * STEP_S, city.walkHeight);
    // Capture poses after placement so a respawn never sweeps across town.
    if (MOVING) traffic.populate(STEP_S, eye);
    const poses = MOVING ? traffic.cars.map(({ x, y, z, yaw }) => ({ x, y, z, yaw })) : [];
    traffic.update(STEP_S, eye);
    const cars: WalkingVehicle[] = [];
    const moving: MovingBody[] = [];
    traffic.cars.forEach(({ active, x, y, z, yaw, length, width, height }, i) => {
      if (!active) return;
      const body = { to: { x, y, z, yaw }, length, width, height };
      cars.push(body);
      const from = poses[i];
      if (from && movesForImpact(from, body.to, body, STEP_S)) moving.push({ ...body, from });
    });
    frames.push({ eye, cars, moving: MOVING ? moving : undefined });
  }
}

type Probe = { x: number; y: number; z: number; radius: number };
const queries: Probe[][] = frames.map(() => []);
function runCrowd(record = false) {
  let frame = 0;
  let hits = 0;
  const collision = record
    ? {
        ...city,
        collideVehicles(x: number, y: number, z: number, radius: number) {
          queries[frame]!.push({ x, y, z, radius });
          return city.collideVehicles(x, y, z, radius);
        },
      }
    : city;
  const sim = createPedestrianSim(collision, surface, undefined, undefined, undefined, options);
  let elapsed = 0,
    checksum = 0;
  for (const { eye, cars, moving } of frames) {
    city.setWalkingVehicles(cars);
    const start = performance.now();
    sim.update(STEP_S, eye.x, eye.z, eye.yaw, moving);
    elapsed += performance.now() - start;
    for (const person of sim.values()) {
      checksum += person.x + person.z;
      if (person.knock?.elapsedS === 0) hits++;
    }
    frame++;
  }
  sim.dispose();
  return { elapsed, checksum, hits };
}

runCrowd(true);

// Replay real vehicle probes. Use the same positions for circle and boarding queries.
function replay(operation: 'vehicles' | 'circle' | 'boarding') {
  let elapsed = 0,
    hits = 0,
    checksum = 0;
  for (const [i, points] of queries.entries()) {
    if (operation === 'vehicles') city.setWalkingVehicles(frames[i]!.cars);
    const start = performance.now();
    for (const { x, y, z, radius } of points) {
      if (operation === 'boarding') {
        const car = city.nearestParkedCar(x, z, ENTER_DISTANCE_M);
        if (car) {
          hits++;
          checksum += car.index;
        }
      } else {
        const result =
          operation === 'vehicles'
            ? city.collideVehicles(x, y, z, radius)
            : city.collideCircle(x, z, radius);
        if (result.hit) hits++;
        checksum += result.x + result.z;
      }
    }
    elapsed += performance.now() - start;
  }
  return { elapsed, hits, checksum };
}

function bench(name: string, run: () => { elapsed: number; checksum: number; hits?: number }) {
  const { hits, checksum } = run();
  const times = Array.from({ length: RUNS }, () => {
    const result = run();
    if (result.hits !== hits || result.checksum !== checksum) throw new Error('Divergent ' + name);
    return result.elapsed;
  }).sort((a, b) => a - b);
  console.log(
    name,
    JSON.stringify({ medianMs: Number(times[Math.floor(RUNS / 2)]!.toFixed(3)), hits, checksum }),
  );
}
console.log({
  frames: frames.length,
  sweeps: frames.reduce((sum, f) => sum + (f.moving?.length ?? 0), 0),
  probes: queries.reduce((sum, q) => sum + q.length, 0),
  runs: RUNS,
});
bench('pedestrians', () => runCrowd());
for (const op of ['vehicles', 'circle', 'boarding'] as const) bench(op, () => replay(op));

// Sidewalks mostly miss cars. Exercise the hit path at every parked car as well.
const WALKER_RADIUS_M = 0.3;
const contacts = Array.from({ length: city.parkedSlotCount() }, (_, i) => city.parkedCar(i)).filter(
  car => car !== null,
);
city.setWalkingVehicles([]);
bench('parked contacts', () => {
  let checksum = 0,
    hits = 0;
  const start = performance.now();
  for (const { x, z } of contacts) {
    const result = city.collideVehicles(x, 0, z, WALKER_RADIUS_M);
    if (result.hit) hits++;
    checksum += result.x + result.z;
  }
  return { elapsed: performance.now() - start, hits, checksum };
});
