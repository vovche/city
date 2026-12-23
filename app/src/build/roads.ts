// Pure road-corridor check, a port of `build_world.py` `buildings_on_roads`: a footprint is on a
// carriageway when its outline is closer than half the road class width to the road polyline.
import { ROAD_WIDTH } from './plan';
import { bounds } from './polygon';
import { boxesNear, pointInQuad, quadBox, type Pt, type Quad } from './geometry';

/** Half of the carriageway width per OSM road class, metres; unknown classes fall back to 5 m. */
export const ROAD_CLASS_HALF: Readonly<Record<string, number>> = Object.fromEntries(
  Object.entries(ROAD_WIDTH).map(([kind, width]) => [kind, width / 2]),
);
export const UNKNOWN_ROAD_HALF = 2.5;

export interface Road {
  kind: string;
  pts: readonly Pt[];
}

export interface RoadConflict {
  kind: string;
  /** metres the outline reaches into the carriageway (0 = touching its edge) */
  depth: number;
}

function pointSegDist(p: Pt, a: Pt, b: Pt): number {
  const abx = b[0] - a[0];
  const abz = b[1] - a[1];
  const length = abx * abx + abz * abz;
  const t =
    length > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * abx + (p[1] - a[1]) * abz) / length)) : 0;
  return Math.hypot(p[0] - (a[0] + abx * t), p[1] - (a[1] + abz * t));
}

function cross(o: Pt, a: Pt, b: Pt): number {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

/** Distance between two segments (0 when they cross). */
export function segmentDistance(p1: Pt, p2: Pt, p3: Pt, p4: Pt): number {
  const d1 = cross(p3, p4, p1);
  const d2 = cross(p3, p4, p2);
  const d3 = cross(p1, p2, p3);
  const d4 = cross(p1, p2, p4);
  if (d1 !== 0 && d2 !== 0 && d3 !== 0 && d4 !== 0 && d1 > 0 !== d2 > 0 && d3 > 0 !== d4 > 0)
    return 0;
  return Math.min(
    pointSegDist(p1, p3, p4),
    pointSegDist(p2, p3, p4),
    pointSegDist(p3, p1, p2),
    pointSegDist(p4, p1, p2),
  );
}

/** Smallest distance from the footprint outline to the polyline (0 when they meet). */
export function outlineDistance(quad: Quad, pts: readonly Pt[]): number {
  let best = Infinity;
  for (let k = 0; k < 4; k++) {
    const a = quad[k]!;
    const b = quad[(k + 1) % 4]!;
    for (let i = 0; i + 1 < pts.length; i++)
      best = Math.min(best, segmentDistance(a, b, pts[i]!, pts[i + 1]!));
  }
  // As in the generator: a road vertex inside the footprint counts as a contact.
  for (const q of pts) if (pointInQuad(q, quad)) return 0;
  return best;
}

/** The first road whose corridor the footprint touches, or null. */
export function roadConflict(quad: Quad, roads: readonly Road[]): RoadConflict | null {
  const box = quadBox(quad);
  for (const { kind, pts } of roads) {
    const half = ROAD_CLASS_HALF[kind] ?? UNKNOWN_ROAD_HALF;
    const roadBox = bounds(pts);
    if (!boxesNear(roadBox, box, half)) continue;
    const reach = outlineDistance(quad, pts);
    if (reach < half) return { kind, depth: half - reach };
  }
  return null;
}
