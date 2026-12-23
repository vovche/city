// Dev-only bootstrap for optional tooling (Inspector V2, Spector.js).
// Attaches tooling APIs to window.__bell without modifying core production application flow.
import type { Scene } from '@babylonjs/core/scene';
import type { BellDebug } from './bell-debug';
import { attachInspectorToDebug, registerInspectorHotkey, type InspectorDebug } from './inspector';
import { attachSpectorToDebug, type SpectorDebug } from './spector';

export interface DevToolsAttachment {
  inspector: InspectorDebug;
  spector: SpectorDebug;
  dispose: () => void;
}

/**
 * Installs dev-only diagnostics on window.__bell:
 * - Babylon Inspector V2 (Alt+I hotkey, ?inspector=1, __bell.inspector)
 * - Spector.js WebGL capture (?spector=1, ?spector=ui, __bell.spector)
 */
export function installDevTools(
  bellDebug: BellDebug,
  scene: Scene,
  canvas?: HTMLCanvasElement,
): DevToolsAttachment {
  const inspector = attachInspectorToDebug(bellDebug, scene);
  const spector = attachSpectorToDebug(bellDebug, canvas);
  const unregisterHotkey = registerInspectorHotkey(scene);

  return {
    inspector,
    spector,
    dispose: () => {
      unregisterHotkey();
    },
  };
}
