// Writes src/drive/ride-stands.json from the built map:  bun tools/rides/place.ts
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spreadStands, standPlace, STAND_ROW, type Candidate } from '../../src/drive/ride-spots';
import { centres, fits, lines, roads, segment, WIDTHS } from '../placement';

const APP = resolve(import.meta.dirname, '../..');
/** Built up: at least this many buildings within the radius. */
const AROUND_M = 150;
const BUILT_AT_LEAST = 12;
const VERGE_M = 2.2;
const STEP_M = 25;
const START = { x: 574, z: 357 };

const candidates: Candidate[] = [];
for (const [kind, points] of roads)
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1]!;
    const [bx, bz] = points[i]!;
    const length = Math.hypot(bx - ax, bz - az);
    if (length < 1) continue;
    const tx = (bx - ax) / length;
    const tz = (bz - az) / length;
    for (let d = STEP_M / 2; d < length; d += STEP_M)
      for (const side of [-1, 1]) {
        const off = (WIDTHS[kind] ?? 7) / 2 + VERGE_M;
        const x = ax + tx * d - tz * side * off;
        const z = az + tz * d + tx * side * off;
        const density = [...centres.near(x, z, AROUND_M)].filter(
          c => Math.hypot(c[0] - x, c[1] - z) < AROUND_M,
        ).length;
        if (density < BUILT_AT_LEAST) continue;
        // Forward is (−sin yaw, −cos yaw): towards the road, the way (tz, −tx) · side.
        const yaw = Math.atan2(-tz * side, tx * side);
        const stand = { x, z, yaw };
        const whole = STAND_ROW.every((_, n) => {
          const p = standPlace(stand, n);
          return [-0.8, 0, 0.8].every(f => fits(p.x - Math.sin(yaw) * f, p.z - Math.cos(yaw) * f));
        });
        // No traffic island: nothing drives behind the row either.
        const open = [4, 8, 12].every(back => {
          const bx0 = x + Math.sin(yaw) * back;
          const bz0 = z + Math.cos(yaw) * back;
          return [...lines.near(bx0, bz0, 12)].every(
            r => segment(bx0, bz0, r.a, r.b) > r.half + 0.3,
          );
        });
        if (whole && open) candidates.push({ ...stand, density });
      }
  }

const start = candidates
  .filter(c => Math.hypot(c.x - START.x, c.z - START.z) > 6)
  .sort((a, b) => Math.hypot(a.x - START.x, a.z - START.z) - Math.hypot(b.x - START.x, b.z - START.z))[0]!; // prettier-ignore
const stands = spreadStands(start, candidates);
const round = (v: number, k = 10): number => Math.round(v * k) / k;
const rows = stands
  .map(s => `  ${JSON.stringify({ x: round(s.x), z: round(s.z), yaw: round(s.yaw, 1000) })}`)
  .join(',\n');
writeFileSync(`${APP}/src/drive/ride-stands.json`, `[\n${rows}\n]\n`);
const far = candidates.filter(c =>
  stands.every(s => Math.hypot(s.x - c.x, s.z - c.z) > 2000),
).length;
console.log(stands.length, 'stands; built-up places farther than 2 km:', far);
console.log('start stand', start.x.toFixed(1), start.z.toFixed(1), start.yaw.toFixed(2));
