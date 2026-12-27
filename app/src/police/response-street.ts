import type { Point, RoadRow } from './route';

const LANE_M = 1.78;
const NEAR_M = 45;
const STREETS = /^(primary|secondary|tertiary|residential|unclassified|trunk)$/;
export type Heading = Point & { yaw: number };

/** Look up the street nearest the approach point, including long straight
 * sections with no vertices for hundreds of metres. Try a different direction
 * when the preferred lane is busy. */
export function responseStreet(
  roads: readonly RoadRow[],
  goal: Heading,
  fits: (p: Heading) => boolean,
  joinM: number,
): Heading | null {
  const c = Math.cos(goal.yaw),
    s = Math.sin(goal.yaw);
  const hits: (Heading & { score: number })[] = [];
  for (const [kind, line] of roads) {
    if (!STREETS.test(kind)) continue;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1]!,
        b = line[i]!;
      const ax = a[0]!,
        az = a[1]!,
        bx = b[0]!,
        bz = b[1]!;
      if (
        goal.x < Math.min(ax, bx) - joinM ||
        goal.x > Math.max(ax, bx) + joinM ||
        goal.z < Math.min(az, bz) - joinM ||
        goal.z > Math.max(az, bz) + joinM
      )
        continue;
      const ex = bx - ax,
        ez = bz - az,
        d2 = ex * ex + ez * ez;
      if (d2 < 1) continue;
      // The intersections of the segment with an arrival circle.
      const offsetX = goal.x - ax,
        offsetZ = goal.z - az;
      const t = (offsetX * ex + offsetZ * ez) / d2;
      const delta = Math.sqrt(
        Math.max(0, (joinM ** 2 - (offsetX - t * ex) ** 2 - (offsetZ - t * ez) ** 2) / d2),
      );
      for (const root of [t - delta, t + delta]) {
        const u = Math.max(0, Math.min(1, root));
        const dx = ax + ex * u - goal.x,
          dz = az + ez * u - goal.z;
        const far = Math.hypot(dx, dz);
        if (far < NEAR_M || far > joinM + 1) continue;
        const yaw = ex * dx + ez * dz > 0 ? Math.atan2(ex, ez) : Math.atan2(-ex, -ez);
        hits.push({
          x: goal.x + dx + Math.cos(yaw) * LANE_M,
          z: goal.z + dz - Math.sin(yaw) * LANE_M,
          yaw,
          score:
            Math.abs(joinM - far) +
            (dx * s + dz * c) * 0.46 +
            Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) * 0.72,
        });
        if (root > 1 || delta === 0) break;
      }
    }
  }
  hits.sort((a, b) => a.score - b.score);
  const found = hits.slice(0, 32).find(fits);
  return found ? { x: found.x, z: found.z, yaw: found.yaw } : null;
}
