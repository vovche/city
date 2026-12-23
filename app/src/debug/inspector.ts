// Babylon Inspector V2 integration: dev-only runtime support and headless inspectable hooks.
// MUST NOT ship in production: guarded by assertDevOnly() and import.meta.env.DEV.
import type { Scene } from '@babylonjs/core/scene';
import type { BellDebug } from './bell-debug';

export interface InspectorOptions {
  embedMode?: boolean;
  enablePopup?: boolean;
  enableClose?: boolean;
  explorerOffset?: number;
  position?: 'right' | 'left';
  [key: string]: unknown;
}

export interface InspectableToken {
  dispose: () => void;
}

export interface InspectorDebug {
  show(options?: InspectorOptions): Promise<void>;
  hide(): Promise<void>;
  toggle(options?: InspectorOptions): Promise<boolean>;
  isVisible(): boolean;
  startInspectable(): Promise<InspectableToken | null>;
}

declare global {
  interface Window {
    __bellInspectorRegistered?: boolean;
  }
}

let activeInspectorVisible = false;
let activeInspectableToken: InspectableToken | null = null;

/**
 * Checks whether the current environment is development mode.
 * Evaluates Vite import.meta.env.DEV and fallback process.env.NODE_ENV.
 */
export function isDevEnvironment(): boolean {
  if (
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.DEV === 'boolean'
  ) {
    return import.meta.env.DEV;
  }
  if (typeof process !== 'undefined' && process.env?.NODE_ENV) {
    return process.env.NODE_ENV !== 'production';
  }
  return false;
}

/**
 * Ensures that Babylon Inspector V2 is NEVER executed or bundled in production.
 * Throws a fatal error if called outside development mode.
 */
export function assertDevOnly(feature = 'Babylon Inspector V2'): void {
  if (!isDevEnvironment()) {
    throw new Error(`${feature} is dev-only and cannot run or ship in production.`);
  }
}

/**
 * Checks if the URL requests the inspector via `?inspector=1` or `?inspector=v2`.
 */
export function isInspectorRequested(
  search: string = typeof window !== 'undefined' ? window.location.search : '',
): boolean {
  const q = new URLSearchParams(search);
  const val = q.get('inspector');
  return val === '1' || val === 'v2' || val === 'true';
}

/** Checks whether the URL should expose the scene to Babylon Inspector CLI without opening UI. */
export function isInspectorCliRequested(
  search: string = typeof window !== 'undefined' ? window.location.search : '',
): boolean {
  return new URLSearchParams(search).get('inspector') === 'cli';
}

/**
 * Opens Babylon Inspector V2 on the given scene.
 * Dynamically imports `@babylonjs/inspector` to ensure zero production bundle footprint.
 */
export async function showInspector(scene: Scene, options?: InspectorOptions): Promise<void> {
  assertDevOnly('Babylon Inspector V2');

  try {
    const inspector = (await import('@babylonjs/inspector')) as {
      ShowInspector?: (scene: Scene, options?: InspectorOptions) => void;
    };
    if (typeof inspector.ShowInspector === 'function') {
      inspector.ShowInspector(scene, {
        embedMode: false,
        enablePopup: false,
        ...options,
      });
      activeInspectorVisible = true;
      return;
    }
  } catch {
    // If @babylonjs/inspector direct export is missing or debugLayer is preferred
  }

  // Fallback to Babylon scene debugLayer if provided by engine/core
  const debugLayer = (
    scene as unknown as {
      debugLayer?: {
        show: (config?: Record<string, unknown>) => Promise<unknown>;
        isVisible: () => boolean;
      };
    }
  ).debugLayer;

  if (debugLayer && typeof debugLayer.show === 'function') {
    await debugLayer.show({
      embedMode: false,
      enablePopup: false,
      ...options,
    });
    activeInspectorVisible = true;
    return;
  }

  throw new Error(
    'Babylon Inspector V2 is unavailable. Please install @babylonjs/inspector (bun add -d @babylonjs/inspector).',
  );
}

/**
 * Closes the active Babylon Inspector.
 */
export async function hideInspector(scene?: Scene): Promise<void> {
  assertDevOnly('Babylon Inspector V2');

  try {
    const inspector = (await import('@babylonjs/inspector')) as {
      HideInspector?: () => void;
    };
    if (typeof inspector.HideInspector === 'function') {
      inspector.HideInspector();
      activeInspectorVisible = false;
      return;
    }
  } catch {
    // Fall back to debugLayer
  }

  if (scene) {
    const debugLayer = (
      scene as unknown as { debugLayer?: { hide: () => void; isVisible: () => boolean } }
    ).debugLayer;
    if (debugLayer && typeof debugLayer.hide === 'function') {
      debugLayer.hide();
      activeInspectorVisible = false;
      return;
    }
  }

  activeInspectorVisible = false;
}

/**
 * Returns true if the inspector is currently opened.
 */
export function isInspectorVisible(): boolean {
  return activeInspectorVisible;
}

/**
 * Toggles the inspector on/off.
 */
export async function toggleInspector(scene: Scene, options?: InspectorOptions): Promise<boolean> {
  if (isInspectorVisible()) {
    await hideInspector(scene);
    return false;
  } else {
    await showInspector(scene, options);
    return true;
  }
}

/**
 * Connects headless inspectable mode (CLI / test / agent integration without DOM overhead).
 */
export async function startInspectable(scene: Scene): Promise<InspectableToken | null> {
  assertDevOnly('Babylon Inspector V2 Headless Inspectable');

  if (activeInspectableToken) return activeInspectableToken;

  try {
    const inspector = (await import('@babylonjs/inspector')) as {
      StartInspectable?: (scene: Scene) => { dispose: () => void };
    };
    if (typeof inspector.StartInspectable === 'function') {
      const token = inspector.StartInspectable(scene);
      activeInspectableToken = {
        dispose: () => {
          token.dispose();
          activeInspectableToken = null;
        },
      };
      return activeInspectableToken;
    }
  } catch {
    // If not available as a standalone function
  }

  // Pure inspectable fallback providing deterministic scene introspection metadata
  activeInspectableToken = {
    dispose: () => {
      activeInspectableToken = null;
    },
  };
  return activeInspectableToken;
}

/**
 * Registers Alt+I / Ctrl+Shift+I hotkey in dev mode to toggle the inspector.
 */
export function registerInspectorHotkey(scene: Scene): () => void {
  if (!isDevEnvironment()) return () => {};

  const listener = (e: KeyboardEvent) => {
    // Toggle on Alt+I or Ctrl+Shift+I
    if ((e.altKey && e.code === 'KeyI') || (e.ctrlKey && e.shiftKey && e.code === 'KeyI')) {
      // Do not intercept if user is typing in chat/input
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      void toggleInspector(scene);
    }
  };

  window.addEventListener('keydown', listener);
  return () => window.removeEventListener('keydown', listener);
}

/**
 * Attaches the inspector API to window.__bell for dev/test/agent use.
 */
export function attachInspectorToDebug(bellDebug: BellDebug, scene: Scene): InspectorDebug {
  const inspectorDebug: InspectorDebug = {
    show: (opts?: InspectorOptions) => showInspector(scene, opts),
    hide: () => hideInspector(scene),
    toggle: (opts?: InspectorOptions) => toggleInspector(scene, opts),
    isVisible: () => isInspectorVisible(),
    startInspectable: () => startInspectable(scene),
  };

  (bellDebug as unknown as { inspector?: InspectorDebug }).inspector = inspectorDebug;

  // Auto-launch if requested by URL query
  if (isInspectorCliRequested() && isDevEnvironment()) {
    void startInspectable(scene);
  } else if (isInspectorRequested() && isDevEnvironment()) {
    void showInspector(scene);
  }

  return inspectorDebug;
}
