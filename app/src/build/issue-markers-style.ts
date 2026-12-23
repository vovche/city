// Pure half of the issue markers: how each issue kind looks, which issues get a marker and
// where coincident markers sit side by side. No Babylon, no DOM.
import type { Issue } from './issues';

/** Head shapes; the numbers are what the fragment shader switches on. */
export const SHAPE = { circle: 0, square: 1, diamond: 2, triangle: 3, hexagon: 4 } as const;
export type Shape = (typeof SHAPE)[keyof typeof SHAPE];

export interface MarkerStyle {
  /** Fill of the head, linear 0..1 RGB. The ring and the halo are shared by every style. */
  fill: readonly [number, number, number];
  shape: Shape;
  /** Higher draws on top and wins ties in picking. */
  rank: number;
  /** Ukrainian group name for a legend. */
  group: string;
}

const BUILDING: MarkerStyle = {
  fill: [0.9, 0.16, 0.18],
  shape: SHAPE.square,
  rank: 4,
  group: 'Будинки',
};
const ROAD_BREAK: MarkerStyle = {
  fill: [0.86, 0.2, 0.62],
  shape: SHAPE.diamond,
  rank: 4,
  group: 'Розриви доріг',
};
const DEAD_END: MarkerStyle = {
  fill: [0.98, 0.8, 0.12],
  shape: SHAPE.diamond,
  rank: 2,
  group: 'Глухі кути',
};
const TREE: MarkerStyle = {
  fill: [0.98, 0.52, 0.1],
  shape: SHAPE.triangle,
  rank: 3,
  group: 'Дерева',
};
const ZONE: MarkerStyle = {
  fill: [0.58, 0.36, 0.95],
  shape: SHAPE.hexagon,
  rank: 1,
  group: 'Зони й контури',
};
const BOUNDS: MarkerStyle = {
  fill: [0.16, 0.56, 0.98],
  shape: SHAPE.circle,
  rank: 0,
  group: 'Межа міста',
};

export const MARKER_STYLE: Readonly<Record<Issue['kind'], MarkerStyle>> = {
  generator: BUILDING,
  'generator-missing': BOUNDS,
  'building-road': BUILDING,
  'building-overlap': BUILDING,
  'tree-road': TREE,
  disconnected: ROAD_BREAK,
  'dead-end': DEAD_END,
  // No real position: the issue's `at` is a [0, 0] placeholder (see issues.ts).
  'unknown-road': BOUNDS,
  'self-intersection': ZONE,
  'zone-overlap': ZONE,
  'out-of-bounds': BOUNDS,
  area: ZONE,
  points: ZONE,
};

/** Kinds without a meaningful map position stay in the list only. */
export const UNPLACED_KINDS: ReadonlySet<Issue['kind']> = new Set([
  'unknown-road',
  'generator-missing',
]);

/** Hard cap: 4 vertices per marker must fit 16-bit indices with room to spare. */
export const MAX_MARKERS = 4096;
/** Markers closer than this on the ground are treated as one spot and fanned out on screen. */
export const SAME_SPOT_M = 0.5;
/** Horizontal step between fanned-out heads, in head radii. */
export const FAN_STEP_R = 2.3;

export interface MarkerSpot {
  issue: Issue;
  style: MarkerStyle;
  x: number;
  z: number;
  /** Horizontal screen offset of the head from its anchor, head radii. */
  fan: number;
}

export interface MarkerLayout {
  spots: MarkerSpot[];
  /** Issues without a place, exact duplicates and the overflow past MAX_MARKERS. */
  skipped: number;
}

const spotKey = (x: number, z: number) =>
  `${Math.round(x / SAME_SPOT_M)},${Math.round(z / SAME_SPOT_M)}`;

/**
 * One marker per distinct (kind, spot): a building against two roads yields one pin. Different
 * kinds on one spot fan out sideways so each stays clickable. Sorted by rank, low first, so
 * the most severe marker draws last (on top).
 */
export function layoutMarkers(issues: readonly Issue[]): MarkerLayout {
  const seen = new Set<string>();
  const bySpot = new Map<string, MarkerSpot[]>();
  const spots: MarkerSpot[] = [];
  let skipped = 0;
  for (const issue of issues) {
    const [x, z] = issue.at;
    if (UNPLACED_KINDS.has(issue.kind) || !Number.isFinite(x) || !Number.isFinite(z)) {
      skipped++;
      continue;
    }
    const spot = spotKey(x, z);
    const key = `${issue.kind}|${spot}`;
    if (seen.has(key) || spots.length >= MAX_MARKERS) {
      skipped++;
      continue;
    }
    seen.add(key);
    const marker: MarkerSpot = { issue, style: MARKER_STYLE[issue.kind], x, z, fan: 0 };
    spots.push(marker);
    const group = bySpot.get(spot);
    if (group) group.push(marker);
    else bySpot.set(spot, [marker]);
  }
  for (const group of bySpot.values()) {
    if (group.length < 2) continue;
    group.sort((a, b) => b.style.rank - a.style.rank);
    group.forEach((m, i) => (m.fan = (i - (group.length - 1) / 2) * FAN_STEP_R));
  }
  // Stable: equal ranks keep the order of the issue list.
  spots.sort((a, b) => a.style.rank - b.style.rank);
  return { spots, skipped };
}
