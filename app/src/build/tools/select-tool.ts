// Selection tool: picks objects, moves them or the whole group, and drags a box over empty ground.
import type { Gestures } from '../edit-gestures';
import { boxCorners } from '../edit-gestures';
import { CLICK_PX } from '../editor-types';
import { quadCentre, type Pt } from '../geometry';
import type { EditorTool, ToolHost } from './types';
import { hoverBuilding, warnReadOnly } from './hover';

export class SelectTool implements EditorTool {
  readonly id = 'select' as const;

  get drafting(): boolean {
    return false;
  }

  press(host: ToolHost, point: Pt, event: PointerEvent, g: Gestures): void {
    const sel = host.selection;
    const picked = sel.pick(point);
    host.setNotice(null);
    if (picked?.kind === 'building' && !host.store.canEdit(picked.index)) {
      if (!event.shiftKey) sel.select(null);
      return warnReadOnly(host, picked.index);
    }
    if (!picked && event.shiftKey && !host.drafting) {
      g.box = { a: [point[0], point[1]], start: true };
      host.store.session.beginChange();
      return;
    }
    if (picked && !event.shiftKey && sel.groupSize > 0 && sel.isSelected(picked)) {
      // A drag of a group member keeps the group; a plain click (no travel) narrows it.
      g.pendingSelect = { selection: picked, x0: event.clientX, y0: event.clientY, travelled: 0 };
    } else sel.select(picked, event.shiftKey);
    sel.beginGroupDrag();
    if (picked?.kind === 'building') {
      const index = picked.index;
      // Measured from the current (edited) centre, not the base one: a second drag adds up.
      const [cx, cz] = quadCentre(host.store.current()[index]!);
      const origin = host.store.editOf(index);
      g.drag = {
        index,
        pressX: point[0],
        pressZ: point[1],
        startX: cx,
        startZ: cz,
        originDx: origin.dx,
        originDz: origin.dz,
        x0: event.clientX,
        y0: event.clientY,
        travelled: 0,
      };
      host.store.session.beginChange();
    } else if (picked?.kind === 'placed') {
      const a = host.store.addedById(picked.id) ?? host.store.treeById(picked.id);
      if (a) {
        g.placedDrag = { id: picked.id, grabX: point[0] - a.x, grabZ: point[1] - a.z };
        host.store.session.beginChange();
      }
    }
  }

  move(host: ToolHost, hit: Pt | null, event: PointerEvent, g: Gestures): void {
    const sel = host.selection;
    if (!g.drag && !g.placedDrag) hoverBuilding(host, hit);
    if (g.box && hit) {
      g.box.start = false;
      sel.boxPreview = boxCorners(g.box.a, hit);
      host.refresh();
    }
    if (g.placedDrag && hit) {
      sel.movePlaced(g.placedDrag.id, [hit[0] - g.placedDrag.grabX, hit[1] - g.placedDrag.grabZ]);
      sel.groupDragPlaced(g.placedDrag.id);
    }
    if (g.pendingSelect) {
      g.pendingSelect.travelled = Math.max(
        g.pendingSelect.travelled,
        Math.hypot(event.clientX - g.pendingSelect.x0, event.clientY - g.pendingSelect.y0),
      );
    }
    if (g.drag) {
      g.drag.travelled = Math.max(
        g.drag.travelled,
        Math.hypot(event.clientX - g.drag.x0, event.clientY - g.drag.y0),
      );
      if (hit) {
        // The grabbed point keeps its place under the pointer while the outline follows.
        let tx = g.drag.startX + hit[0] - g.drag.pressX;
        let tz = g.drag.startZ + hit[1] - g.drag.pressZ;
        if (host.snap) {
          tx = Math.round(tx);
          tz = Math.round(tz);
        }
        const dx = g.drag.originDx + tx - g.drag.startX;
        const dz = g.drag.originDz + tz - g.drag.startZ;
        host.store.session.apply(host.store.idAt(g.drag.index), { dx, dz });
        sel.groupDrag(g.drag.index, dx, dz);
      }
      host.refresh();
    }
  }

  release(host: ToolHost, _event: PointerEvent, g: Gestures): void {
    const session = host.store.session;
    if (g.drag) {
      // A click only selects: a jitter under CLICK_PX is thrown away, whatever was moved before.
      if (g.drag.travelled < CLICK_PX) session.cancelChange();
      else session.endChange();
      g.drag = null;
      host.refresh();
    }
    if (g.placedDrag) {
      // A click only selects: endChange keeps an undo step only if the object really moved.
      session.endChange();
      g.placedDrag = null;
      host.refresh();
    }
    if (g.pendingSelect) {
      if (g.pendingSelect.travelled < CLICK_PX) host.selection.select(g.pendingSelect.selection);
      g.pendingSelect = null;
      host.refresh();
    }
    if (g.box) {
      session.endChange();
      const end = g.hoverPoint;
      if (!g.box.start && end) host.selection.selectInBox(g.box.a, end);
      g.box = null;
      host.selection.boxPreview = null;
    }
  }
}
