// Whether this browser can draw the town as pages, and the way back to the classic renderer when it
// turns out that it cannot. Said once in the console and shown in the diagnostics.
import type { Engine } from '@babylonjs/core/Engines/engine';
import type { PageStorage } from './resume';

const REFUSED_KEY = 'bell.pages.refused';
const TRIAL_KEY = 'bell.pages.trial';

/** What the pass needs beyond WebGL 2 itself. */
const LEAST = { layers: 256, uniformBlock: 16 * 1024, vertexTextures: 2, samplers: 16 };

/** Why pages cannot work here, or null. */
export function pageProblem(engine: Engine): string | null {
  const {
    isWebGPU,
    webGLVersion,
    _gl: gl,
  } = engine as unknown as {
    isWebGPU?: boolean;
    webGLVersion?: number;
    _gl?: WebGL2RenderingContext;
  };
  if (isWebGPU) return 'обрано WebGPU';
  if (!gl || (webGLVersion ?? 1) < 2) return 'немає WebGL 2';
  const least = (name: number, value: number): boolean =>
    (gl.getParameter(name) as number) >= value;
  if (!least(gl.MAX_ARRAY_TEXTURE_LAYERS, LEAST.layers)) return 'замало шарів текстури';
  if (!least(gl.MAX_UNIFORM_BLOCK_SIZE, LEAST.uniformBlock)) return 'замалий блок даних';
  if (!least(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS, LEAST.vertexTextures))
    return 'немає текстур у вершинах';
  if (!least(gl.MAX_TEXTURE_IMAGE_UNITS, LEAST.samplers)) return 'замало текстур на шейдер';
  // The surface worker needs all three to unpack even the first previews. WebGL 2 can
  // be available without them, so use classic directly instead of starting pages and reloading.
  for (const name of ['Worker', 'createImageBitmap', 'OffscreenCanvas'] as const)
    if (typeof globalThis[name] !== 'function') return `немає ${name}`;
  return null;
}

/** Drawing by the processor, where the classic town is more than twice as fast. */
const SOFTWARE = /swiftshader|llvmpipe|basic render|software/i;

export const softwareProblem = (gpu: string): string | null =>
  SOFTWARE.test(gpu) ? 'немає відеокарти' : null;

/** Remembers for this tab that pages failed after the start. */
export function refusePages(storage: PageStorage, reason: string): void {
  try {
    storage?.setItem(REFUSED_KEY, reason);
  } catch {
    // Without storage the next start tries again; `mayRestart` stops the loop.
  }
}

export function refusedPages(storage: PageStorage): string | null {
  try {
    return storage?.getItem(REFUSED_KEY) ?? null;
  } catch {
    return null;
  }
}

/**
 * A phone short of memory closes the tab while the new town loads and tells nobody. So a start
 * leaves a mark until the town has run for a while. A mark that is still there says that the last
 * start died: the reason comes back, and this tab goes on with the classic town.
 */
export function beginTrial(storage: PageStorage): string | null {
  try {
    if (!storage?.getItem(TRIAL_KEY)) {
      storage?.setItem(TRIAL_KEY, '1');
      return null;
    }
  } catch {
    return null;
  }
  endTrial(storage);
  const reason = 'вкладка закрилася під час запуску';
  refusePages(storage, reason);
  return reason;
}

/** The town runs, or the player left or hid the page: a tab that ends now says nothing about it. */
export function endTrial(storage: PageStorage): void {
  try {
    storage?.removeItem(TRIAL_KEY);
  } catch {
    // Nothing was kept.
  }
}

/** Without the graphics card everything fails, which says nothing about the town. */
export const isGpuLost = (engine: Engine): boolean =>
  (engine as unknown as { _gl?: WebGL2RenderingContext })._gl?.isContextLost() ?? false;
