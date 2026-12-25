// The nearest place on a street, where a towed car is set down. Pure.

export interface RoadSpot {
  x: number;
  z: number;
  yaw: number;
}

export function nearestRoadSpot(
  roads: readonly [string, number[][]][],
  x: number,
  z: number,
): RoadSpot | null {
  let best: RoadSpot | null = null;
  let bestDistance = Infinity;
  for (const [kind, points] of roads) {
    if (kind === 'pedestrian') continue;
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1] as [number, number];
      const [bx, bz] = points[i] as [number, number];
      const ex = bx - ax;
      const ez = bz - az;
      const length = ex * ex + ez * ez;
      if (length < 1e-6) continue;
      const t = Math.min(Math.max(((x - ax) * ex + (z - az) * ez) / length, 0), 1);
      const px = ax + ex * t;
      const pz = az + ez * t;
      const distance = Math.hypot(x - px, z - pz);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = { x: px, z: pz, yaw: Math.atan2(-ex, -ez) };
      }
    }
  }
  return best;
}
