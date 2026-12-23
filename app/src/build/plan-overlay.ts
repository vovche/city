// The package is already visible in the tiles. The two data layers draw only the
// difference. Informational geometry and handles exist only in their respective tools.
import { natureDraft } from './nature-ink';
import { Blueprint } from './blueprint';
import type { OverlayDeps } from './overlay-renderer';
import { noInfill } from './road-source';
import { ROAD_WIDTH, ZONE_COLOUR } from './plan';
import { HIGHLIGHT, INK, PAPER, WARNING, type Ink } from './plan-ink';
import { parcel, ribbon, ROAD_COLOUR } from './plan-symbols';
import type { SessionDiff } from './applied';

export class PlanOverlay {
  private readonly network: Blueprint;
  private readonly nodes: Blueprint;
  private readonly roads: Blueprint;
  private readonly land: Blueprint;
  private readonly zones: Blueprint;
  private readonly draft: Blueprint;
  private diff?: SessionDiff;
  private roadKey = '';
  private zoneKey = '';

  constructor(private readonly deps: OverlayDeps) {
    const layer = (name: string, order: number) =>
      new Blueprint(deps.scene, deps.store.heightAt, 'edit/plan-' + name, order);
    this.land = layer('land', -11);
    this.network = layer('network', -10);
    this.zones = layer('zones', -9);
    this.roads = layer('roads', -8);
    this.nodes = layer('nodes', -7);
    this.draft = layer('draft', -1);
  }

  redraw(): void {
    const { store, tools } = this.deps;
    const { visible } = tools;
    const diff = store.diff;
    if (this.diff !== diff) {
      this.diff = diff;
      const { changed, removed } = diff;
      this.roadKey = JSON.stringify([changed.roads, removed.roads]);
      this.zoneKey = JSON.stringify([changed.zones, removed.zones]);
    }
    if (visible.roads) this.roads.draw(this.roadKey, ink => this.changedRoads(ink, diff));
    else this.roads.show(false);
    if (visible.ground)
      this.zones.draw(this.zoneKey, ink => {
        for (const z of diff.changed.zones ?? []) parcel(ink, z.poly, z.kind, 'zone');
        for (const z of diff.removed.zones ?? []) ink.demolition(z.poly);
      });
    else this.zones.show(false);

    if (tools.tool === 'road' && visible.roads) {
      // Mapped context never changes. The much smaller connectivity layer follows the graph.
      this.network.draw(store.packageRoads, ink => {
        for (const r of store.packageRoads)
          ink.path(r.pts, ROAD_WIDTH[r.kind] ?? 5, ROAD_COLOUR[r.kind] ?? '#6989bd', 0.54);
      });
      this.nodes.draw(store.graph, ink => this.connectivity(ink));
    } else {
      this.network.show(false);
      this.nodes.show(false);
    }
    if (tools.tool === 'zone' && visible.ground) {
      this.land.draw(store.applied, ink => {
        for (const poly of noInfill) parcel(ink, poly, 'none', 'base');
        for (const z of store.applied.zones ?? [])
          ink.path(z.poly, 0.55, ZONE_COLOUR[z.kind], 0.8, true);
      });
    } else this.land.show(false);

    const target = tools.bulldozer.plan;
    if (tools.tool === 'bulldozer' && target?.id) {
      this.draft.draw(target, ink => {
        if (target.kind === 'road') ribbon(ink, target.points, target.roadKind, 'remove');
        else {
          ink.fill(target.points, WARNING, 0.35);
          ink.demolition(target.points);
        }
      });
      return;
    }
    if (!tools.planning) {
      this.draft.show(false);
      return;
    }
    const radius = Math.max(0.75, Math.min(6, this.deps.camera.altitude * 0.009));
    const zone = tools.zone;
    // A static selection only changes on an edit or when the handles rescale.
    // Live drafts and vertex drags must always follow the pointer.
    const key =
      tools.tool === 'zone' && visible.ground && zone.selected && !zone.drafting
        ? JSON.stringify([zone.selected.poly, zone.kind, zone.warning, radius])
        : undefined;
    this.draft.draw(key, ink => this.drawDraft(ink, radius));
  }

  private changedRoads(ink: Ink, { changed, removed }: SessionDiff): void {
    const { store } = this.deps;
    for (const row of changed.roads ?? []) {
      const road = (row.remove ? store.packageRoads : store.roads).find(r => r.id === row.id);
      if (road) ribbon(ink, road.pts, road.kind, row.remove ? 'remove' : 'road');
    }
    for (const row of removed.roads ?? []) {
      if (row.pts && row.kind) ribbon(ink, row.pts, row.kind, 'remove');
      else {
        const road = store.packageRoads.find(r => r.id === row.id);
        if (road) ink.path(road.pts, 1.8, HIGHLIGHT, 1);
      }
    }
  }

  private connectivity(ink: Ink): void {
    const { store } = this.deps;
    const { disconnected, deadEnds } = store.graph;
    for (const i of disconnected) ink.path(store.roads[i]!.pts, 1.6, WARNING, 0.95);
    for (const n of deadEnds) {
      ink.dot(n.at, 2.5, INK);
      ink.dot(n.at, 1.85, HIGHLIGHT);
    }
  }

  private drawDraft(ink: Ink, radius: number): void {
    const { tools, store, view } = this.deps;
    if (tools.nature) return natureDraft(ink, tools, radius);
    if (tools.tool === 'road' && tools.visible.roads) {
      const road = tools.road;
      if (road.hover && road.hover !== road.selected)
        ribbon(ink, road.hover.pts, road.hover.kind, 'hover');
      for (const r of road.targets(tools)) ribbon(ink, r.pts, r.kind, 'selected');
      if (road.drafting) {
        ribbon(ink, road.preview, road.style.kind, 'draft', !!road.hits.length);
        for (const p of road.points) ink.handle(p, radius, HIGHLIGHT);
        if (tools.visible.buildings)
          for (const hit of road.hits) {
            const index = store.indexOf(hit.id);
            if (
              index >= 0
                ? view.isHidden({ kind: 'building', index })
                : view.isHidden({ kind: 'placed', id: hit.id })
            )
              continue;
            const lift = store.lifts[index] ?? 0;
            ink.fan(hit.quad, WARNING, 0.6, lift);
            ink.demolition(hit.quad, lift);
          }
      }
      if (road.cursor) {
        if (road.snapped) ink.dot(road.cursor, radius * 2.4, HIGHLIGHT, 0.5);
        ink.handle(road.cursor, radius * 1.2, road.snapped ? HIGHLIGHT : PAPER);
      }
    }
    if (tools.tool === 'zone' && tools.visible.ground) {
      const zone = tools.zone;
      const poly = zone.preview;
      const style = zone.warning
        ? 'invalid'
        : zone.dragging
          ? 'moving'
          : zone.selected
            ? 'selected'
            : 'draft';
      parcel(ink, poly, zone.kind, style);
      for (const p of poly) ink.handle(p, radius, zone.warning ? WARNING : ZONE_COLOUR[zone.kind]);
    }
  }

  dispose(): void {
    for (const layer of [this.land, this.network, this.zones, this.roads, this.nodes, this.draft])
      layer.dispose();
  }
}
