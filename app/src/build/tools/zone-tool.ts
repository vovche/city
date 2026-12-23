// A drag manipulates a temporary polygon. Only a valid release can replace a zone.
import { boxCorners } from '../edit-gestures';
import { CLICK_PX } from '../editor-types';
import type { Pt } from '../geometry';
import { ISSUE_LABEL, outside, zoneProblem } from '../issues';
import {
  planId,
  privatePolicy,
  validPrivate,
  type PrivatePolicy,
  type ZoneEdit,
  type ZoneKind,
} from '../plan';
import { insidePolygon, POLYGON_MAX_POINTS, polygonArea } from '../polygon';
import { distance, planKey, type PlanAction, type ZonePanel, type ZoneShape } from './plan-types';
import type { EditorTool, ToolHost } from './types';

interface Drag {
  id: number;
  vertex: number | null;
  start: Pt;
}

const reach = (host: ToolHost) => Math.max(1, Math.min(7, host.camera.altitude * 0.012));
const zonesOf = (host: ToolHost) => host.store.session.value.zones ?? [];

export class ZoneTool implements EditorTool {
  readonly id = 'zone';
  shape: ZoneShape = 'rectangle';
  kind: ZoneKind = 'park';
  policy: PrivatePolicy = {};
  selected: ZoneEdit | null = null;
  points: Pt[] = [];
  cursor: Pt | null = null;
  drawing = false;
  warning: string | null = null;
  private drag: Drag | null = null;

  get drafting(): boolean {
    return this.points.length > 0 || !!this.drag;
  }
  get dragging(): boolean {
    return this.drag?.vertex != null;
  }

  get preview(): Pt[] {
    if (this.dragging) return this.points;
    if (this.selected) return this.selected.poly;
    const first = this.points[0];
    if (!first || !this.cursor) return this.points;
    if (this.shape === 'rectangle') return boxCorners(first, this.cursor);
    return distance(this.cursor, this.points.at(-1)!) > 0.01
      ? [...this.points, this.cursor]
      : this.points;
  }

  private validate(host: ToolHost, poly: Pt[]): string | null {
    const issue = zoneProblem(poly, zonesOf(host), this.selected?.id ?? '', host.store.mapFrame);
    return issue ? ISSUE_LABEL[issue.kind] + (issue.other ? ' · ' + issue.other : '') : null;
  }

  private point(host: ToolHost, hit: Pt, event: PointerEvent): Pt {
    return event.shiftKey ? hit : host.snapPoint(hit);
  }

  press(host: ToolHost, hit: Pt, event: PointerEvent): void {
    if (!host.canPlace('ground') || this.drag) return;
    host.setNotice(null);
    const start: Pt = [event.clientX, event.clientY];
    const p = this.point(host, hit, event);
    if (!this.drawing) {
      const selected = this.selected;
      const vertex = selected?.poly.findIndex(q => distance(hit, q) <= reach(host)) ?? -1;
      if (selected && vertex >= 0) {
        this.drag = { id: event.pointerId, vertex, start };
        this.points = [...selected.poly];
        host.refresh();
        return;
      }
      const zone = zonesOf(host).find(z => insidePolygon(hit, z.poly));
      if (zone) {
        this.cancel();
        this.selected = zone;
        this.kind = zone.kind;
        this.policy = privatePolicy(zone);
        host.refresh();
        return;
      }
    }
    this.selected = null;
    this.drawing = true;
    this.cursor = null;
    this.warning = null;
    if (outside(p, host.store.mapFrame)) {
      host.setNotice('Виберіть точку в межах міста.');
    } else if (this.shape === 'rectangle') {
      if (this.points[0]) {
        this.cursor = p;
        this.finish(host);
      } else {
        this.points = [p];
        this.drag = { id: event.pointerId, vertex: null, start };
      }
    } else if (this.points.length >= 3 && distance(p, this.points[0]!) <= reach(host)) {
      this.finish(host);
    } else if (this.points.length >= POLYGON_MAX_POINTS) host.setNotice('До 200 вершин на зону.');
    else if (!this.points.length || distance(p, this.points.at(-1)!) > 0.01) {
      this.points.push(p);
      if (this.points.length >= 3) this.warning = this.validate(host, this.points);
    }
    host.refresh();
  }

  move(host: ToolHost, hit: Pt | null, event: PointerEvent): void {
    if (!host.visible.ground || !this.drafting || (this.drag && event.pointerId !== this.drag.id))
      return;
    this.cursor = hit ? this.point(host, hit, event) : null;
    if (this.drag?.vertex != null && this.cursor) this.points[this.drag.vertex] = this.cursor;
    else if (
      this.shape === 'polygon' &&
      this.cursor &&
      this.points.length >= 3 &&
      distance(this.cursor, this.points[0]!) <= reach(host)
    )
      this.cursor = null;
    const poly = this.preview;
    this.warning = poly.length >= 3 ? this.validate(host, poly) : null;
    host.refresh();
  }

  release(host: ToolHost, event: PointerEvent): void {
    const drag = this.drag;
    if (
      !drag ||
      event.pointerId !== drag.id ||
      (event.button !== 0 && event.type !== 'pointercancel')
    )
      return;
    const ground = host.camera.groundPoint(event.clientX, event.clientY);
    const cancelled = event.type === 'pointercancel' || !ground;
    const travelled = distance(drag.start, [event.clientX, event.clientY]);
    if (cancelled || travelled < CLICK_PX) {
      if (cancelled || this.dragging) this.abortDrag();
      else this.drag = null; // first click of a two-click rectangle
      host.refresh();
      return;
    }
    const p = this.point(host, [ground.x, ground.z], event);
    if (drag.vertex !== null) this.points[drag.vertex] = p;
    else this.cursor = p;
    this.finish(host);
    if (this.drag) this.abortDrag();
    host.refresh();
  }

  abortDrag(): void {
    if (!this.drag) return;
    const current = this.selected;
    this.cancel();
    this.selected = current;
  }

  private parcel(id: string, poly: Pt[]): ZoneEdit {
    return { id, kind: this.kind, poly, ...(this.kind === 'private' ? this.policy : {}) };
  }

  private finish(host: ToolHost): void {
    const rows = zonesOf(host);
    const id = this.selected?.id ?? planId('z', rows);
    if (!id) return host.setNotice('Вичерпано номери зон.');
    // Enter never silently includes the moving pointer as an extra polygon vertex.
    const poly = this.shape === 'rectangle' && !this.dragging ? this.preview : this.points;
    this.warning = this.validate(host, poly);
    if (this.warning) return host.setNotice(this.warning);
    const zone = this.parcel(id, poly);
    const zones = this.selected ? rows.map(z => (z.id === id ? zone : z)) : [...rows, zone];
    host.store.session.setPlan({ zones });
    this.cancel();
    this.selected = zonesOf(host).find(z => z.id === id) ?? null;
    host.setNotice(null);
  }

  action(host: ToolHost, action: PlanAction): void {
    if (action.type !== 'cancel' && !host.canPlace('ground')) return;
    host.setNotice(null);
    const current = this.selected;
    switch (action.type) {
      case 'cancel':
        this.cancel();
        break;
      case 'draw':
      case 'shape':
        this.cancel();
        if (action.type === 'shape') this.shape = action.shape;
        this.drawing = true;
        break;
      case 'back':
        if (this.drag) this.abortDrag();
        else this.points.pop();
        this.cursor = null;
        this.warning = null;
        break;
      case 'zone':
      case 'private':
        if (this.drag) break;
        if (action.type === 'zone') this.kind = action.kind;
        else {
          if (this.kind !== 'private' || !validPrivate(action.patch)) break;
          this.policy = privatePolicy({ ...this.policy, ...action.patch });
        }
        if (current) {
          const zones = zonesOf(host).map(z =>
            z.id === current.id ? this.parcel(z.id, z.poly) : z,
          );
          host.store.session.setPlan({ zones });
          this.selected = zonesOf(host).find(z => z.id === current.id) ?? null;
        }
        break;
      case 'finish':
        if (this.drafting && !this.dragging) this.finish(host);
        break;
      case 'remove':
        if (current && !this.drag) {
          host.store.session.setPlan({ zones: zonesOf(host).filter(z => z.id !== current.id) });
          this.cancel();
        }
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
    this.drawing = false;
    this.selected = this.cursor = this.drag = this.warning = null;
    this.points = [];
  }

  panel(host: ToolHost): ZonePanel {
    const poly = this.preview;
    return {
      tool: this.id,
      visible: host.visible.ground,
      selected: !!this.selected,
      drawing: this.drawing,
      dragging: this.dragging,
      id: this.selected?.id ?? null,
      kind: this.kind,
      policy: this.policy,
      shape: this.shape,
      points: this.selected ? poly.length : this.points.length,
      area: polygonArea(poly),
      canFinish:
        !this.dragging &&
        (this.shape === 'rectangle' ? poly.length === 4 : this.points.length >= 3),
      warning: this.warning,
    };
  }
}
