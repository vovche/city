// Diagnostics for the current plan in world space. Rendering/visibility never affects them.
import { boxesNear, quadCentre, segmentDistance, type Box, type Pt, type Quad } from './geometry';
import { bounds, polygonProblem, polygonsOverlap } from './polygon';
import { ROAD_WIDTH, type ZoneEdit } from './plan';
import { outlineDistance, type RoadConflict } from './roads';
import type { MapFrame } from './minimap';
import type { RoadGraph } from './road-graph';
import type { Street } from './road-source';
import type { EditSession, TreeEdit } from './session';

export const ISSUE_LABEL = {
  generator: 'Генератор відхилив правку',
  'generator-missing': 'Генератор не знайшов об’єкт',
  'building-road': 'Будинок на дорозі',
  'building-overlap': 'Перетин будинків',
  'tree-road': 'Дерево на дорозі',
  disconnected: 'Немає з’єднання з містом',
  'dead-end': 'Глухий кут',
  'unknown-road': 'Немає дороги в пакеті',
  'self-intersection': 'Контур перетинає сам себе',
  'zone-overlap': 'Зона накладається на іншу',
  'out-of-bounds': 'За межею міста',
  area: 'Площа має бути від 25 м² до 1 км²',
  points: 'Потрібно від 3 до 200 вершин',
} as const;
export interface Issue {
  id: string;
  kind: keyof typeof ISSUE_LABEL;
  at: Pt;
  other?: string;
}
export interface Footprint {
  id: string;
  quad: Quad;
  box: Box;
}
export interface Diagnostics {
  issues: Issue[];
  conflicts: Map<string, RoadConflict>;
}
export interface IssueInput {
  frame: MapFrame;
  footprints: readonly Footprint[];
  roads: readonly Street[];
  graph?: RoadGraph;
  baseline?: { disconnected: ReadonlySet<string>; deadEnds: ReadonlySet<string> };
  changed: EditSession;
  trees: readonly TreeEdit[];
}

export function outside([x, z]: Pt, frame: MapFrame): boolean {
  return x < frame.x0 || z < frame.z0 || x > frame.x0 + frame.size || z > frame.z0 + frame.size;
}

export function zoneProblem(
  poly: readonly Pt[],
  zones: readonly ZoneEdit[],
  id: string,
  frame: MapFrame,
): Issue | null {
  const at: Pt = poly[0] ?? [0, 0];
  const kind = polygonProblem(poly);
  if (kind) return { id, kind, at };
  const beyond = poly.find(p => outside(p, frame));
  if (beyond) return { id, kind: 'out-of-bounds', at: beyond };
  const hit = zones.find(z => z.id !== id && polygonsOverlap(z.poly, poly));
  return hit ? { id, at, kind: 'zone-overlap', other: hit.id } : null;
}

/** Broad phase uses precomputed footprint bounds even when following the pointer. */
export function roadHits(
  pts: readonly Pt[],
  kind: string,
  footprints: readonly Footprint[],
): Footprint[] {
  const box = bounds(pts),
    half = (ROAD_WIDTH[kind] ?? 5) / 2;
  return footprints.filter(b => boxesNear(box, b.box, half) && outlineDistance(b.quad, pts) < half);
}

export function findIssues(input: IssueInput): Diagnostics {
  const { frame, footprints, roads, graph, changed, trees } = input;
  const issues: Issue[] = [];
  const conflicts = new Map<string, RoadConflict>();
  const changes = new Set([...changed.buildings, ...changed.added].map(b => b.id));
  const changedRoads = new Set(changed.roads?.filter(r => r.kind).map(r => r.id));
  const changedTrees = new Set(changed.trees.map(t => t.id));
  const checkBounds = (id: string, pts: readonly Pt[]) => {
    const at = pts.find(p => outside(p, frame));
    if (at) issues.push({ id, at, kind: 'out-of-bounds' });
  };
  const moved = footprints.filter(b => changes.has(b.id));
  for (const b of moved) {
    checkBounds(b.id, b.quad);
    for (const other of footprints) {
      if (
        other === b ||
        (changes.has(other.id) && other.id <= b.id) ||
        !boxesNear(b.box, other.box, 0)
      )
        continue;
      if (polygonsOverlap(b.quad, other.quad))
        issues.push({
          id: b.id,
          kind: 'building-overlap',
          at: quadCentre(b.quad),
          other: other.id,
        });
    }
  }
  for (const [i, r] of roads.entries()) {
    const edited = !!r.id && changedRoads.has(r.id);
    if (edited && r.id!.startsWith('r/')) checkBounds(r.id!, r.pts);
    // Deleting a connector can strand unchanged ways. Existing islands and old dead
    // ends belong to the map overlay, not to the operator's list of new problems.
    if (
      r.id &&
      graph?.disconnected.has(i) &&
      (input.baseline ? !input.baseline.disconnected.has(r.id) : edited)
    )
      issues.push({ id: r.id, kind: 'disconnected', at: r.pts[0]! });
    const half = (ROAD_WIDTH[r.kind] ?? 5) / 2;
    if (edited || moved.length) {
      const box = bounds(r.pts);
      for (const b of edited ? footprints : moved) {
        if (!boxesNear(box, b.box, half)) continue;
        const depth = half - outlineDistance(b.quad, r.pts);
        if (depth <= 0) continue;
        conflicts.set(b.id, { kind: r.kind, depth });
        issues.push({
          id: b.id,
          kind: 'building-road',
          at: quadCentre(b.quad),
          other: r.id ?? undefined,
        });
      }
    }
    for (const tree of trees) {
      if (!edited && !changedTrees.has(tree.id)) continue;
      const at: Pt = [tree.x, tree.z];
      if (r.pts.some((p, i) => i > 0 && segmentDistance(at, r.pts[i - 1]!, p) < half))
        issues.push({ id: tree.id, kind: 'tree-road', at, other: r.id ?? undefined });
    }
  }
  for (const road of changed.roads ?? []) {
    if (!road.remove && !roads.some(r => r.id === road.id))
      issues.push({ id: road.id, kind: 'unknown-road', at: [0, 0] });
  }
  if (graph)
    for (const node of graph.deadEnds)
      for (const i of node.ways) {
        const id = roads[i]!.id;
        if (
          id &&
          (input.baseline ? !input.baseline.deadEnds.has(String(node.at)) : changedRoads.has(id))
        ) {
          issues.push({ id, kind: 'dead-end', at: node.at });
          break;
        }
      }
  for (const t of changed.trees) checkBounds(t.id, [[t.x, t.z]]);
  for (const f of changed.fences) checkBounds(f.id, f.pts);
  for (const z of [...(changed.zones ?? []), ...(changed.treeAreas ?? [])])
    checkBounds(z.id, z.poly);
  return { issues, conflicts };
}
