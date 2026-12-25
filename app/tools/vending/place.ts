// Writes src/drive/vending-spots.json from the built map:  bun tools/vending/place.ts
// A machine stands with its back to a house wall that looks at a road, on the pavement side of it.
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spreadSpots, type Spot, type SpotCandidate } from '../../src/drive/vending-spots';
import { centres, drive, fits, grid, lines, roads, segment, WIDTHS, type P } from '../placement';

const APP = resolve(import.meta.dirname, '../..');
/** Built up: at least this many buildings within the radius. */
const AROUND_M = 150;
const BUILT_AT_LEAST = 10;
/** Middle of the machine out of the wall, m; it is 0.7 deep. */
const OUT_M = 0.5;
/** A wall this long holds a machine, and this far from the edge of a road looks at it, m. */
const WALL_M = 2;
const ROAD_M = 14;

const widest = Math.max(...Object.values(WIDTHS));
/** Solid fences of the villages: none through the machine or between it and its buyer. */
const fences = grid<readonly [P, P]>();
for (const [ax, az, bx, bz] of drive.regionFences)
  fences.add(
    [[ax!, az!], [bx!, bz!]],
    Math.min(ax!, bx!), Math.min(az!, bz!), Math.max(ax!, bx!), Math.max(az!, bz!),
  ); // prettier-ignore
const fenced = (x: number, z: number): boolean =>
  [...fences.near(x, z, 2)].some(([a, b]) => segment(x, z, a, b) < 0.6);
/** Way to the nearest road edge from a point, and towards it. */
function road(x: number, z: number): { gap: number; dx: number; dz: number } | null {
  let best: { gap: number; dx: number; dz: number } | null = null;
  for (const { a, b, half } of lines.near(x, z, ROAD_M + widest)) {
    const gap = segment(x, z, a, b) - half;
    if (best && gap >= best.gap) continue;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); // prettier-ignore
    const length = Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) || 1;
    best = { gap, dx: (a[0] + dx * t - x) / length, dz: (a[1] + dz * t - z) / length };
  }
  return best && best.gap < ROAD_M ? best : null;
}

const candidates: SpotCandidate[] = [];
for (const row of [...drive.buildings, ...drive.regionBuildings]) {
  if (row.length < 8) continue;
  const cx = (row[0]! + row[4]!) / 2;
  const cz = (row[1]! + row[5]!) / 2;
  const density = [...centres.near(cx, cz, AROUND_M)].filter(
    c => Math.hypot(c[0] - cx, c[1] - cz) < AROUND_M,
  ).length;
  if (density < BUILT_AT_LEAST) continue;
  for (let i = 0; i < 8; i += 2) {
    const ax = row[i]!;
    const az = row[i + 1]!;
    const bx = row[(i + 2) % 8]!;
    const bz = row[(i + 3) % 8]!;
    const length = Math.hypot(bx - ax, bz - az);
    if (length < WALL_M) continue;
    const mx = (ax + bx) / 2;
    const mz = (az + bz) / 2;
    let nx = (bz - az) / length;
    let nz = -(bx - ax) / length;
    if (nx * (mx - cx) + nz * (mz - cz) < 0) [nx, nz] = [-nx, -nz];
    const x = mx + nx * OUT_M;
    const z = mz + nz * OUT_M;
    const way = road(x, z);
    if (!way || way.dx * nx + way.dz * nz < 0.7) continue;
    // Room for the machine and for the one who buys, never on a carriageway.
    const front = [x + nx * 0.9, z + nz * 0.9] as const;
    if (fenced(x, z) || fenced(front[0], front[1])) continue;
    if (!fits(x, z, 0.4, 0.8) || !fits(front[0], front[1], 0.7, 0.3)) continue;
    // Forward is (−sin yaw, −cos yaw): the front of the machine looks away from the wall.
    candidates.push({ x, z, yaw: Math.atan2(-nx, -nz), density });
  }
}

const START = { x: drive.spawn.x, z: drive.spawn.z };
const from = (c: Spot): number => Math.hypot(c.x - START.x, c.z - START.z);
const start = [...candidates].filter(c => from(c) > 4).sort((a, b) => from(a) - from(b))[0]!;
const spots = spreadSpots(start, candidates);
const round = (v: number, k = 10): number => Math.round(v * k) / k;
const rows = spots
  .map(
    s => `  ${JSON.stringify({ x: round(s.x, 100), z: round(s.z, 100), yaw: round(s.yaw, 1000) })}`,
  )
  .join(',\n');
writeFileSync(`${APP}/src/drive/vending-spots.json`, `[\n${rows}\n]\n`);
console.log(spots.length, 'machines from', candidates.length, 'walls;', roads.length, 'roads');
console.log('start machine', start, 'from the spawn', from(start).toFixed(1), 'm');
