// Pointer half of the editor input: presses, drags and releases on the canvas. Tool-specific
// work is dispatched to the active tool of the tool manager; camera pan/look stay here.
import { CLICK_PX } from './editor-types';
import { sampleSettings } from './tools/sample';
import { isTyping } from './edit-keys';
import type { Editor } from './editor';
import type { Gestures } from './edit-gestures';

/** Handler of the swallowed canvas events (`pointerdown`, `pointermove`, `pointerup`, ...). */
export function createPointerHandler(
  canvas: HTMLCanvasElement,
  editor: Editor,
  g: Gestures,
): (event: Event) => void {
  return (event: Event): void => {
    if (event.target !== canvas) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.type === 'contextmenu') return;
    const e = event as PointerEvent;
    if (editor.saveWindowOpen || (e.pointerType === 'touch' && e.isPrimary === false)) return;
    if (event.type === 'pointerdown') {
      // preventDefault above suppresses the browser's usual focus transfer. A click on
      // the map must still return Enter, numbers and shortcuts to the active tool.
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && isTyping(focused)) focused.blur();
      canvas.setPointerCapture?.(e.pointerId);
      g.sample = null;
      g.marker = null;
      // The fence tool ends its run on a right click instead of tilting the camera.
      if (e.button === 2 && !e.altKey && editor.tools.rightClick(e, g)) {
        // consumed by the active tool
      } else if (e.button === 1) g.pan = [e.clientX, e.clientY];
      else if (e.button === 2 || e.altKey) {
        g.look = [e.clientX, e.clientY];
        if (e.button === 0)
          g.sample = { id: e.pointerId, tool: editor.tool, x: e.clientX, y: e.clientY };
      } else if (e.button === 0) {
        // A pin is a navigation target only in select mode. It never steals a drawing gesture.
        if (
          editor.tool === 'select' &&
          !e.shiftKey &&
          !e.ctrlKey &&
          !e.metaKey &&
          !editor.session.inChange
        ) {
          const issue = editor.analysis.markers.pick(e.clientX, e.clientY);
          if (issue) {
            g.marker = { id: e.pointerId, x: e.clientX, y: e.clientY, issue };
            return;
          }
        }
        const ground = editor.tools.planning
          ? editor.camera.groundPoint(e.clientX, e.clientY)
          : null;
        const hit = editor.tools.planning
          ? ground
            ? ([ground.x, ground.z] as const)
            : null
          : editor.pointAt(e.clientX, e.clientY);
        if (!hit) return;
        editor.tools.pointerDown(hit, e, g);
      }
    } else if (event.type === 'pointermove') {
      if (g.marker) {
        if (
          g.marker.id !== e.pointerId ||
          Math.hypot(e.clientX - g.marker.x, e.clientY - g.marker.y) < CLICK_PX
        )
          return;
        g.pan = [g.marker.x, g.marker.y];
        g.marker = null;
      }
      if (g.sample) {
        if (g.sample.id !== e.pointerId) return;
        if (Math.hypot(e.clientX - g.sample.x, e.clientY - g.sample.y) < CLICK_PX) return;
        g.sample = null;
      }
      if (g.pan) {
        editor.camera.dragPan(e.clientX - g.pan[0], e.clientY - g.pan[1]);
        g.pan = [e.clientX, e.clientY];
      } else if (g.look) {
        editor.camera.dragTilt(e.clientX - g.look[0], e.clientY - g.look[1]);
        g.look = [e.clientX, e.clientY];
      }
      // Ground point here: the scene pick costs ~10 ms and is worth it only for a click.
      const ground = editor.camera.groundPoint(e.clientX, e.clientY);
      const hit = ground ? ([ground.x, ground.z] as [number, number]) : null;
      g.hoverPoint = hit;
      if (!editor.tools.planning || (!g.pan && !g.look)) editor.tools.pointerMove(hit, e, g);
    } else if (event.type === 'pointerup' || event.type === 'pointercancel') {
      if (g.marker) {
        const { marker } = g;
        if (marker.id !== e.pointerId) return;
        g.marker = null;
        if (
          event.type === 'pointerup' &&
          editor.tool === 'select' &&
          editor.analysis.markers.isEnabled &&
          Math.hypot(e.clientX - marker.x, e.clientY - marker.y) < CLICK_PX &&
          editor.store.plan.diagnostics.issues.includes(marker.issue)
        )
          editor.analysis.focusIssue(marker.issue);
        return;
      }
      const click = g.sample;
      if (click && click.id !== e.pointerId) return;
      g.sample = null;
      if (
        click &&
        event.type === 'pointerup' &&
        editor.tool === click.tool &&
        Math.hypot(e.clientX - click.x, e.clientY - click.y) < CLICK_PX
      ) {
        const hit = editor.camera.groundPoint(click.x, click.y);
        if (hit) sampleSettings(editor.tools, [hit.x, hit.z]);
      }
      editor.tools.pointerUp(e, g);
    }
  };
}
