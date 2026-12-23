// Derived plan state is keyed by immutable session snapshots. Camera movement and a
// draft pointer update must not reconstruct a city graph or recheck every footprint.
import { quadCentre, type Pt } from './geometry';
import type { SessionStore } from './session-store';
import type { EditSession } from './session';
import { sessionDiff, type SessionDiff } from './applied';
import { bounds } from './polygon';
import { findIssues, type Diagnostics, type Footprint, type IssueInput } from './issues';
import { effectiveRoads, type Street } from './road-source';
import { roadGraph, type RoadGraph } from './road-graph';
import { roadsLengthKm } from './stats';

interface Derived {
  value: EditSession;
  roads: Street[];
  layout: string;
  graph?: RoadGraph;
  diff?: SessionDiff;
  km: number;
  footprints?: Footprint[];
  diagnostics?: Diagnostics;
}

// Changing asphalt or a fence policy has no effect on graph topology.
const layoutOf = (v: EditSession) =>
  JSON.stringify(v.roads?.filter(r => r.pts || r.remove).map(r => [r.id, r.pts]) ?? []);

export class PlanState {
  private baked?: {
    roads: Street[];
    layout: string;
    graph?: RoadGraph;
    baseline?: IssueInput['baseline'];
  };
  private get original() {
    const { packageRoads, applied } = this.store;
    return (this.baked ??= {
      roads: effectiveRoads(packageRoads, applied.roads ?? [], applied.roads),
      layout: layoutOf(applied),
    });
  }

  private get baseline() {
    const original = this.original;
    if (original.baseline) return original.baseline;
    const graph = (original.graph ??= roadGraph(original.roads));
    return (original.baseline = {
      disconnected: new Set(
        [...graph.disconnected]
          .map(i => original.roads[i]!.id)
          .filter((id): id is string => id !== null),
      ),
      deadEnds: new Set(graph.deadEnds.map(node => String(node.at))),
    });
  }
  private cache?: Derived;
  constructor(private readonly store: SessionStore) {}

  private data(): Derived {
    const { session, applied, packageRoads } = this.store;
    const value = session.value;
    const prev = this.cache;
    if (prev?.value === value) return prev;
    const sameNetwork = prev && JSON.stringify(prev.value.roads) === JSON.stringify(value.roads);
    const roads = sameNetwork
      ? prev.roads
      : effectiveRoads(packageRoads, value.roads ?? [], applied.roads);
    const layout = sameNetwork ? prev.layout : layoutOf(value);
    const unchanged = prev && layout === prev.layout;
    this.cache = {
      value,
      roads,
      layout,
      graph: unchanged ? prev.graph : undefined,
      km: unchanged ? prev.km : roadsLengthKm(roads),
    };
    return this.cache;
  }
  get roads() {
    return this.data().roads;
  }
  get graph() {
    const c = this.data();
    if (c.graph) return c.graph;
    if (c.layout === this.original.layout)
      return (c.graph = this.original.graph ??= roadGraph(this.original.roads));
    return (c.graph = roadGraph(c.roads));
  }
  get diff() {
    const c = this.data();
    return (c.diff ??= sessionDiff(c.value, this.store.applied));
  }
  get km() {
    return this.data().km;
  }

  get footprints(): Footprint[] {
    const c = this.data();
    if (c.footprints) return c.footprints;
    const footprints: Footprint[] = [];
    const removed = new Set(c.value.buildings.filter(b => b.remove).map(b => b.id));
    this.store.current().forEach((quad, i) => {
      const id = this.store.footprintIds[i];
      if (id && !removed.has(id)) footprints.push({ id, quad, box: bounds(quad) });
    });
    for (const a of c.value.added) {
      const quad = this.store.addedQuad(a);
      footprints.push({ id: a.id, quad, box: bounds(quad) });
    }
    c.footprints = footprints;
    return footprints;
  }

  // The generator reports a stable id. Keep its problem on this exact snapshot and
  // reuse the expensive geometric checks. A retry or the next edit drops the marker.
  setBakeError(id?: string) {
    const c = this.data();
    if (!id && !c.diagnostics) return;
    const { issues, conflicts } = this.diagnostics;
    const local = issues.filter(i => i.kind !== 'generator' && i.kind !== 'generator-missing');
    if (id) {
      const at = this.entityPoint(id);
      local.unshift(
        at ? { id, kind: 'generator', at } : { id, kind: 'generator-missing', at: [0, 0] },
      );
    }
    if (id || local.length !== issues.length) c.diagnostics = { issues: local, conflicts };
  }

  private entityPoint(id: string): Pt | undefined {
    const { store } = this;
    const value = store.session.value;
    const placed = store.treeById(id) ?? store.addedById(id);
    if (placed) return [placed.x, placed.z];
    const index = store.indexOf(id);
    if (index >= 0) return quadCentre(store.current()[index]!);
    const matches = (row: { id: string | null }) => row.id === id;
    return (
      store.fenceById(id)?.pts[0] ??
      value.treeAreas?.find(matches)?.poly[0] ??
      value.zones?.find(matches)?.poly[0] ??
      value.roads?.find(matches)?.pts?.[0] ??
      store.packageRoads.find(matches)?.pts[0]
    );
  }

  get diagnostics(): Diagnostics {
    const c = this.data();
    if (c.diagnostics) return c.diagnostics;
    const { changed } = this.diff;
    const roadsChanged = changed.roads?.some(r => r.kind);
    const networkChanged = c.layout !== this.original.layout;
    return (c.diagnostics = findIssues({
      frame: this.store.mapFrame,
      changed,
      footprints:
        roadsChanged || changed.added.length || changed.buildings.length ? this.footprints : [],
      roads: c.roads,
      graph: networkChanged ? this.graph : undefined,
      baseline: networkChanged ? this.baseline : undefined,
      trees: c.value.trees,
    }));
  }
}
