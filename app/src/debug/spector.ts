// Spector.js opt-in WebGL diagnostic workflow.
// Strict rules:
// - Dev-only and opt-in: NEVER activates unless explicitly requested (?spector=1, ?spector=ui, or __bell.spector.init()).
// - Local reproducible dependencies only: NO remote CDN in production or development.
import type { BellDebug } from './bell-debug';
import type { ICapture, Spector } from 'spectorjs';

export interface SpectorOptions {
  displayUI?: boolean;
}

export interface SpectorDebug {
  isRequested(): boolean;
  isAvailable(): boolean;
  init(options?: SpectorOptions): Promise<Spector | null>;
  capture(canvas?: HTMLCanvasElement): Promise<ICapture | null>;
  displayUI(): void;
}

let activeSpector: Spector | null = null;
let spectorAvailable = false;

/**
 * Checks whether Spector.js diagnostics were requested via URL parameter:
 * `?spector=1`, `?spector=true`, or `?spector=ui`.
 */
export function isSpectorRequested(
  search: string = typeof window !== 'undefined' ? window.location.search : '',
): boolean {
  const q = new URLSearchParams(search);
  const val = q.get('spector');
  return val === '1' || val === 'true' || val === 'ui';
}

/**
 * Checks if the visible Spector floating UI was specifically requested via `?spector=ui`.
 */
export function isSpectorUiRequested(
  search: string = typeof window !== 'undefined' ? window.location.search : '',
): boolean {
  const q = new URLSearchParams(search);
  return q.get('spector') === 'ui';
}

/**
 * Initializes Spector.js diagnostics using project-local npm package.
 * Guarantees NO remote CDN scripts are ever fetched.
 */
export async function initSpector(options?: SpectorOptions): Promise<Spector | null> {
  if (activeSpector) {
    if (options?.displayUI) {
      activeSpector.displayUI();
    }
    return activeSpector;
  }

  try {
    const spectorModule = (await import('spectorjs')) as {
      Spector?: new () => Spector;
    };
    if (spectorModule.Spector) {
      const instance = new spectorModule.Spector();
      instance.spyCanvases();
      if (options?.displayUI) {
        instance.displayUI();
      }
      activeSpector = instance;
      spectorAvailable = true;
      return instance;
    }
  } catch {
    // Graceful fallback when spectorjs is not yet installed in node_modules
    console.warn(
      'Spector.js is not installed locally. Run "bun add -d spectorjs" to enable WebGL diagnostics.',
    );
  }

  return null;
}

/**
 * Captures a single WebGL frame from the given canvas (or #scene by default).
 * Resolves with complete capture command data (draw calls, shaders, uniforms).
 */
export async function captureFrame(targetCanvas?: HTMLCanvasElement): Promise<ICapture | null> {
  const canvas =
    targetCanvas ??
    (typeof document !== 'undefined'
      ? (document.getElementById('scene') as HTMLCanvasElement | null)
      : null);

  if (!canvas) {
    throw new Error('Canvas element #scene not found for Spector WebGL capture.');
  }

  const spector = await initSpector();
  if (!spector) {
    throw new Error('Spector.js is not initialized. Ensure spectorjs is installed locally.');
  }

  const capture = new Promise<ICapture>((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error('Spector WebGL frame capture timed out after 10000ms.'));
    }, 10000);

    spector.onCapture.add((capture: ICapture) => {
      clearTimeout(timeout);
      resolve(capture);
    });

    spector.captureCanvas(canvas);
  });

  // Frozen test pages do not have a requestAnimationFrame loop. Ask the game to render one frame
  // after Spector arms the canvas so the CLI capture is deterministic in both frozen and live runs.
  await window.__bell?.renderOnce();
  return capture;
}

/**
 * Displays the Spector.js floating UI if active.
 */
export function displaySpectorUI(): void {
  if (activeSpector) {
    activeSpector.displayUI();
  }
}

/**
 * Returns true if the spectorjs package was successfully loaded.
 */
export function isSpectorAvailable(): boolean {
  return spectorAvailable;
}

/**
 * Attaches Spector.js diagnostic API to window.__bell for agent and test workflows.
 */
export function attachSpectorToDebug(
  bellDebug: BellDebug,
  canvas?: HTMLCanvasElement,
): SpectorDebug {
  const spectorDebug: SpectorDebug = {
    isRequested: () => isSpectorRequested(),
    isAvailable: () => isSpectorAvailable(),
    init: (opts?: SpectorOptions) => initSpector(opts),
    capture: (c?: HTMLCanvasElement) => captureFrame(c ?? canvas),
    displayUI: () => displaySpectorUI(),
  };

  (bellDebug as unknown as { spector?: SpectorDebug }).spector = spectorDebug;

  // If user requested ?spector=1 or ?spector=ui in query params, initialize immediately
  if (isSpectorRequested()) {
    void initSpector({ displayUI: isSpectorUiRequested() });
  }

  return spectorDebug;
}
