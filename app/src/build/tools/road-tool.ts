// A polyline is private until it is finished. Selecting a street is a separate state:
// a policy command changes every named way in a single history transaction.
import type { Pt } from '../geometry';
import { outside, roadHits, type Footprint } from '../issues';
import {
  MAX_ROAD_POINTS,
  ROAD_NAME_LIMIT,
  osmId,
  planId,
  tooClose,
  validMix,
  type RoadPolicy,
  type RoadKind,
} from '../plan';
import { bakeEndpoints, pickRoad, snapRoad } from '../road-graph';
import { streetChange, type Street } from '../road-source';
import { lineLength, planKey, type PlanAction, type RoadPanel } from './plan-types';
import type { EditorTool, ToolHost } from './types';

const NO_ID = 'Пакет не містить однозначного ID цієї дороги.';
const TOO_CLOSE = 'Відстань між сусідніми точками має бути щонайменше 1 м.';

export class RoadTool implements EditorTool {
  readonly id = 'road';
  points: Pt[] = [];
  cursor: Pt | null = null;
  snapped = false;
  drawing = false;
  selected: Street | null = null;
  hover: Street | null = null;
  whole = true;
  name = '';
  style: RoadPolicy & { kind: RoadKind } = { kind: 'residential' };
  hits: Footprint[] = [];

  get drafting(): boolean {
    return this.points.length > 0;
  }
  get preview(): Pt[] {
    return this.cursor && this.cursor !== this.points.at(-1)
      ? [...this.points, this.cursor]
      : this.points;
  }

  private aim(host: ToolHost, hit: Pt, free: boolean): Pt {
    const graph = host.store.graph;
    const point = snapRoad(hit, this.points.at(-1), graph.nodes, free);
    this.snapped = !free && graph.nodes.some(n => n.at === point);
    return point;
  }

  press(host: ToolHost, hit: Pt, event: PointerEvent): void {
    if (!host.canPlace('roads')) return;
    host.setNotice(null);
    if (!this.drawing && !event.shiftKey) {
      const road = pickRoad(hit, host.store.roads);
      if (road) {
        this.cancel();
        this.selected = road;
        host.refresh();
        return;
      }
    }
    this.selected = this.hover = null;
    this.drawing = true;
    const point = this.aim(host, hit, event.shiftKey);
    const prev = this.points.at(-1);
    if (outside(point, host.store.mapFrame)) host.setNotice('Виберіть точку в межах міста.');
    else if (this.points.length >= MAX_ROAD_POINTS) host.setNotice('До 400 точок на дорогу.');
    else if (prev && tooClose([prev, point])) host.setNotice(TOO_CLOSE);
    else {
      this.points.push(point);
      this.cursor = null;
      this.hits = this.findHits(host);
    }
    host.refresh();
  }

  move(host: ToolHost, hit: Pt | null, event: PointerEvent): void {
    if (!host.visible.roads) return;
    this.hover = !this.drawing && hit && !event.shiftKey ? pickRoad(hit, host.store.roads) : null;
    this.cursor = !this.hover && hit ? this.aim(host, hit, event.shiftKey) : null;
    if (!this.cursor) this.snapped = false;
    this.hits = this.findHits(host);
    host.refresh();
  }

  private findHits(host: ToolHost): Footprint[] {
    const pts = this.preview;
    return pts.length < 2 ? [] : roadHits(pts, this.style.kind, host.store.plan.footprints);
  }

  targets(host: ToolHost, all = this.whole): Street[] {
    const s = this.selected;
    if (!s) return [];
    if (!all || !s.name || !s.id || !osmId(s.id)) return [s];
    return host.store.roads.filter(r => r.name === s.name && (!r.id || osmId(r.id)));
  }

  private finish(host: ToolHost): void {
    const { session, roads, mapFrame } = host.store;
    if (this.points.length < 2) return host.setNotice('Позначте щонайменше дві точки.');
    const pts = bakeEndpoints(this.points, roads);
    if (tooClose(pts)) return host.setNotice(TOO_CLOSE);
    if (pts.some(p => outside(p, mapFrame)))
      return host.setNotice('Дорога виходить за межі міста.');
    const rows = session.value.roads ?? [];
    const id = planId('r', [...rows, ...host.store.packageRoads]);
    if (!id) return host.setNotice('Вичерпано номери доріг.');
    const name = this.name.trim();
    if (
      !session.setPlan({ roads: [...rows, { id, pts, ...this.style, ...(name ? { name } : {}) }] })
    )
      return host.setNotice('Перевірте параметри дороги.');
    this.cancel();
    this.name = '';
    this.selected = host.store.roads.find(r => r.id === id) ?? null;
  }

  private edit(host: ToolHost, patch: RoadPolicy | 'remove' | 'reset'): void {
    const { session } = host.store;
    if (!this.selected) {
      if (typeof patch === 'object') {
        this.style = { ...this.style, ...patch, kind: patch.kind ?? this.style.kind };
        this.hits = this.findHits(host);
      }
      return;
    }
    const ids = this.targets(host).map(r => r.id);
    if (!ids.every((id): id is string => !!id)) return host.setNotice(NO_ID);
    const rows = streetChange(session.value.roads ?? [], ids, patch);
    const previous = this.selected.id;
    session.setPlan({ roads: rows });
    this.selected = host.store.roads.find(r => r.id === previous) ?? null;
    this.hover = null;
  }

  action(host: ToolHost, action: PlanAction): void {
    if (action.type !== 'cancel' && !host.canPlace('roads')) return;
    host.setNotice(null);
    switch (action.type) {
      case 'draw':
      case 'cancel':
        this.cancel();
        this.drawing = action.type === 'draw';
        break;
      case 'back':
        this.points.pop();
        this.hits = this.findHits(host);
        break;
      case 'finish':
        if (this.drafting) this.finish(host);
        break;
      case 'name':
        if (!this.selected) this.name = [...action.name].slice(0, ROAD_NAME_LIMIT).join('');
        break;
      case 'street':
        this.whole = action.all;
        break;
      case 'remove':
      case 'reset':
        this.edit(host, action.type);
        break;
      case 'policy':
        if (action.patch.fences && !validMix(action.patch.fences))
          host.setNotice('Вага хоча б одного паркану має бути додатною.');
        else this.edit(host, action.patch);
        break;
    }
    host.refresh();
  }

  rightClick(host: ToolHost): boolean {
    if (!this.drafting) return false;
    this.action(host, { type: 'finish' });
    return true;
  }

  keyDown(host: ToolHost, event: KeyboardEvent): boolean {
    const action = planKey(event.code);
    if (!action) return false;
    this.action(host, action);
    return true;
  }

  cancel(): void {
    this.points = [];
    this.hover = this.selected = null;
    this.cursor = null;
    this.hits = [];
    this.drawing = this.snapped = false;
    this.whole = true;
  }

  panel(host: ToolHost): RoadPanel {
    const selection = this.selected;
    const targets = this.targets(host);
    const edits = host.store.session.value.roads ?? [];
    const rows = targets.map(t => edits.find(edit => edit.id === t.id));
    const row = selection && edits.find(r => r.id === selection.id);
    const editable = targets.every(r => !!r.id);
    const mixed = {
      kind: targets.some(t => t.kind !== selection?.kind) || rows.some(r => r?.kind !== row?.kind),
      surface: rows.some(r => r?.surface !== row?.surface),
      fences: rows.some(r => JSON.stringify(r?.fences) !== JSON.stringify(row?.fences)),
    };
    return {
      tool: this.id,
      visible: host.visible.roads,
      drawing: this.drawing,
      selected: !!selection,
      canFinish: this.points.length >= 2,
      points: this.points.length,
      name: selection?.name ?? this.name,
      id: selection?.id ?? null,
      whole: this.whole,
      ways: this.targets(host, true).length,
      policy: selection ? (row ?? {}) : this.style,
      mixed,
      kind: selection?.kind ?? this.style.kind,
      baseKind: selection
        ? (host.store.packageRoads.find(r => r.id === selection.id)?.kind ?? selection.kind)
        : this.style.kind,
      snapped: this.snapped,
      length: selection
        ? targets.reduce((n, r) => n + lineLength(r.pts), 0)
        : lineLength(this.preview),
      editable,
      canReset: rows.some(r => r && !r.pts),
      warning: !editable
        ? NO_ID
        : this.hits.length
          ? 'Будинків на шляху — ' + this.hits.length
          : null,
    };
  }
}
