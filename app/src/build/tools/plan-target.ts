// A mapped road is removed by ID. A street drawn by the operator (including
// one already baked) belongs to the full session, just like areas and zones.
import type { Pt } from '../geometry';
import { roadLabel, ZONE_KINDS, type TreeArea } from '../plan';
import { insidePolygon, polygonArea } from '../polygon';
import { pickRoad } from '../road-graph';
import { streetChange } from '../road-source';
import type { ToolHost } from './types';

export type PlanTarget =
  | { kind: 'road'; id: string | null; label: string; points: readonly Pt[]; roadKind: string }
  | { kind: 'zone' | 'area'; id: string; label: string; points: Pt[] };

export function groveAt(host: ToolHost, point: Pt, op?: TreeArea['op']): TreeArea | undefined {
  if (!host.visible.trees) return;
  const areas = host.store.session.value.treeAreas ?? [];
  // A clear often encloses a grove. Give the specific planting priority.
  for (const kind of op ? [op] : ['scatter', 'clear']) {
    for (let i = areas.length - 1; i >= 0; i--) {
      const a = areas[i]!;
      if (a.op === kind && insidePolygon(point, a.poly)) return a;
    }
  }
}

export function planTarget(host: ToolHost, point: Pt): PlanTarget | null {
  const road = host.visible.roads && pickRoad(point, host.store.roads);
  if (road)
    return {
      kind: 'road',
      id: road.id,
      label: road.name || roadLabel(road.kind),
      points: road.pts,
      roadKind: road.kind,
    };
  const area = groveAt(host, point);
  const zone =
    host.visible.ground && host.store.session.value.zones?.find(z => insidePolygon(point, z.poly));
  if (zone && (!area || polygonArea(zone.poly) < polygonArea(area.poly)))
    return { kind: 'zone', id: zone.id, label: ZONE_KINDS[zone.kind], points: zone.poly };
  if (area)
    return {
      kind: 'area',
      id: area.id,
      label: area.op === 'scatter' ? 'Посадка дерев' : 'Вирубка',
      points: area.poly,
    };
  return null;
}

export function deletePlanTarget(host: ToolHost, target: PlanTarget): boolean {
  const s = host.store.session;
  const { roads = [], zones = [], treeAreas = [] } = s.value;
  if (!target.id) {
    host.setNotice('Пакет не містить однозначного ID цієї дороги.');
    host.refresh();
    return false;
  }
  switch (target.kind) {
    case 'road':
      return s.setPlan({ roads: streetChange(roads, [target.id], 'remove') });
    case 'zone':
      return s.setPlan({ zones: zones.filter(z => z.id !== target.id) });
    case 'area':
      return s.setPlan({ treeAreas: treeAreas.filter(a => a.id !== target.id) });
  }
}
