// Live area strokes, separate from the immutable layer of committed edits.
import { HIGHLIGHT, INK, PAPER, WARNING, type Ink } from './plan-ink';
import type { ToolManager } from './tool-manager';
import { scatterPoints } from './scatter';
import { treeSwatch } from './palette';

export function natureDraft(ink: Ink, tools: ToolManager, radius: number) {
  const tool = tools.nature;
  if (!tool || !tools.visible.trees) return;
  const poly = tool.preview;
  if (tool.id === 'clear') {
    if (!tool.warning && poly.length >= 3) ink.fill(poly, WARNING, 0.14);
    ink.path(poly, 1.15, PAPER, 0.94, true);
    ink.path(poly, 0.72, WARNING, 1, true);
    for (const p of tool.points) ink.handle(p, radius, WARNING);
    if (tool.cursor) ink.handle(tool.cursor, radius, tool.warning ? WARNING : HIGHLIGHT);
    return;
  }
  const kind = tools.options.tree;
  const color = treeSwatch(kind)?.hex ?? INK;
  for (const a of tool.stamps) {
    ink.fan(a.poly, '#44cd89', 0.23);
    ink.path(a.poly, 0.56, color, 1, true);
  }
  if (!poly.length) return;
  ink.fan(poly, tool.warning ? WARNING : '#59ed9c', 0.2);
  ink.path(poly, 1, PAPER, 1, true);
  ink.path(poly, 0.58, tool.warning ? WARNING : color, 1, true);
  if (tool.warning) return;
  const id = tools.store.session.nextTreeId();
  const dots = scatterPoints({ id, op: 'scatter', poly, kind, perHa: tool.perHa }, 100);
  for (const p of dots) ink.dot(p, Math.min(1.2, tool.radius * 0.06), color);
}
