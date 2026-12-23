// A stroke stays local until release. Clearing is a polygon over generated
// vegetation only; explicit trees and grove stamps keep their IDs and positions.
import { disc, type Pt } from '../geometry';
import { ISSUE_LABEL, outside, zoneProblem } from '../issues';
import { polygonArea, POLYGON_MAX_POINTS } from '../polygon';
import { scatterCount, type Scatter } from '../scatter';
import { distance, planKey, type PlanAction, type NaturePanel } from './plan-types';
import type { EditorTool, ToolHost } from './types';

export const MIN_RADIUS = 5;
export const MAX_RADIUS = 60;
const MAX_STROKE = 128;
const EMPTY_BRUSH = 'Збільште радіус або густоту, щоб посадити хоча б одне дерево.';
const circle = (p: Pt, r: number): Pt[] =>
  disc(p[0], p[1], r, 32).map(([x, z]) => [+x.toFixed(3), +z.toFixed(3)]);

export class NatureTool implements EditorTool {
  cursor: Pt | null = null;
  points: Pt[] = [];
  stamps: Scatter[] = [];
  radius = 16;
  perHa = 180;
  warning: string | null = null;
  private active: number | null = null;
  constructor(readonly id: 'brush' | 'clear') {}

  get drafting(): boolean {
    return this.active !== null || !!this.points.length;
  }
  get preview(): Pt[] {
    if (this.id === 'brush') return this.cursor ? circle(this.cursor, this.radius) : [];
    if (this.points.length && this.cursor && distance(this.cursor, this.points.at(-1)!) > 0.01)
      return [...this.points, this.cursor];
    return this.points;
  }
  private problem(host: ToolHost, poly: Pt[]): string | null {
    const issue = zoneProblem(poly, [], '', host.store.mapFrame);
    if (issue) return ISSUE_LABEL[issue.kind];
    if (this.id === 'brush' && !scatterCount(poly, this.perHa)) return EMPTY_BRUSH;
    return null;
  }
  private closes(host: ToolHost, p: Pt): boolean {
    return (
      this.points.length >= 3 &&
      distance(this.points[0]!, p) <= Math.max(1, Math.min(7, host.camera.altitude * 0.012))
    );
  }
  private stamp(host: ToolHost, p: Pt): boolean {
    const poly = circle(p, this.radius);
    this.warning = this.problem(host, poly);
    if (this.warning) return false;
    const id = host.store.session.nextTreeId(this.stamps.map(a => a.id));
    this.stamps.push({ id, op: 'scatter', poly, kind: host.options.tree, perHa: this.perHa });
    this.points.push(p);
    return true;
  }
  private extend(host: ToolHost, hit: Pt): void {
    const spacing = 2 * this.radius;
    while (this.stamps.length < MAX_STROKE) {
      const last = this.points.at(-1)!;
      const d = distance(hit, last);
      if (d < spacing) return;
      const p: Pt = [
        last[0] + ((hit[0] - last[0]) * spacing) / d,
        last[1] + ((hit[1] - last[1]) * spacing) / d,
      ];
      if (!this.stamp(host, p)) return;
    }
    this.warning = 'До 128 кіл за один рух. Відпустіть пензель і продовжте.';
  }

  press(host: ToolHost, hit: Pt, event: PointerEvent): void {
    if (!host.canPlace('trees') || this.active !== null) return;
    const p = event.shiftKey ? hit : host.snapPoint(hit);
    host.setNotice(null);
    this.warning = null;
    this.cursor = null;
    if (this.id === 'brush') {
      if (!this.stamp(host, p)) return host.setNotice(this.warning);
      this.active = event.pointerId;
    } else if (outside(p, host.store.mapFrame)) return host.setNotice(ISSUE_LABEL['out-of-bounds']);
    else if (this.closes(host, p)) return this.finish(host);
    else if (this.points.length >= POLYGON_MAX_POINTS) return host.setNotice(ISSUE_LABEL.points);
    else if (!this.points.length || distance(this.points.at(-1)!, p) > 0.01) this.points.push(p);
    host.refresh();
  }
  move(host: ToolHost, hit: Pt | null, event: PointerEvent): void {
    if (!host.visible.trees || (this.active !== null && event.pointerId !== this.active)) return;
    const p = hit && (event.shiftKey ? hit : host.snapPoint(hit));
    if (this.active !== null) {
      if (p) this.extend(host, p);
    } else {
      this.cursor = p && this.id === 'clear' && this.closes(host, p) ? null : p;
      const poly = this.preview;
      this.warning = poly.length >= 3 ? this.problem(host, poly) : null;
    }
    host.refresh();
  }
  release(host: ToolHost, event: PointerEvent): void {
    if (this.active !== event.pointerId || (event.button !== 0 && event.type !== 'pointercancel'))
      return;
    if (event.type !== 'pointercancel' && host.visible.trees) {
      const point = host.camera.groundPoint(event.clientX, event.clientY);
      if (point) this.extend(host, [point.x, point.z]);
      const session = host.store.session;
      if (this.stamps.length)
        session.setPlan({ treeAreas: [...(session.value.treeAreas ?? []), ...this.stamps] });
      if (this.warning) host.setNotice(this.warning);
    }
    this.cancel();
    host.refresh();
  }

  private finish(host: ToolHost): void {
    if (this.id !== 'clear' || !host.canPlace('trees')) return;
    this.warning = this.problem(host, this.points);
    if (this.warning) return host.setNotice(this.warning);
    const s = host.store.session;
    s.setPlan({
      treeAreas: [
        ...(s.value.treeAreas ?? []),
        { id: s.nextTreeId(), op: 'clear', poly: this.points },
      ],
    });
    this.cancel();
    host.setNotice(null);
    host.refresh();
  }
  action(host: ToolHost, action: PlanAction): void {
    if (action.type === 'finish') return this.finish(host);
    if (action.type === 'cancel') this.cancel();
    else if (action.type === 'back' && this.id === 'clear') {
      this.points.pop();
      this.cursor = null;
    } else if (action.type === 'brush' && this.id === 'brush' && !this.drafting) {
      const { radius = this.radius, perHa = this.perHa } = action;
      if (
        !Number.isFinite(radius) ||
        radius < MIN_RADIUS ||
        radius > MAX_RADIUS ||
        !Number.isInteger(perHa) ||
        perHa < 10 ||
        perHa > 400
      )
        return;
      this.radius = radius;
      this.perHa = perHa;
    } else return;
    this.warning = null;
    host.setNotice(null);
    host.refresh();
  }
  rightClick(host: ToolHost): boolean {
    if (this.id !== 'clear' || !this.drafting) return false;
    this.finish(host);
    return true;
  }
  keyDown(host: ToolHost, event: KeyboardEvent): boolean {
    const action = planKey(event.code);
    if (!action || !this.drafting || action.type === 'remove') return false;
    this.action(host, action);
    return true;
  }
  cancel(): void {
    this.cursor = this.warning = this.active = null;
    this.points = [];
    this.stamps = [];
  }
  panel(host: ToolHost): NaturePanel {
    const poly = this.id === 'brush' ? circle([0, 0], this.radius) : this.points;
    return {
      tool: 'nature',
      mode: this.id,
      visible: host.visible.trees,
      kind: host.options.tree,
      points: this.points.length,
      area: polygonArea(poly),
      perHa: this.perHa,
      radius: this.radius,
      count: scatterCount(poly, this.perHa) * Math.max(1, this.stamps.length),
      warning: this.warning,
    };
  }
}
