// Whether this browser can draw the town as pages, and the way back to the classic renderer when it
// turns out that it cannot. Said once in the console and shown in the diagnostics.
import type { Engine } from '@babylonjs/core/Engines/engine';
import type { PageStorage } from './resume';

const REFUSED_KEY = 'bell.pages.refused';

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
