// Experimental WebGPU switch. The default stays WebGL2; the settings checkbox (or ?webgpu=1)
// asks for WebGPU on the next start. A start that never reaches the first rendered frames
// leaves a "pending" boot mark, and the following start goes back to WebGL2 by itself, so a
// broken driver can never lock the player out of the game.
import { Engine } from '@babylonjs/core/Engines/engine';
import { WebGPUEngine } from '@babylonjs/core/Engines/webgpuEngine';
import { Material } from '@babylonjs/core/Materials/material';
import { WebGPUTintWASM } from '@babylonjs/core/Engines/WebGPU/webgpuTintWASM';
import type { Scene } from '@babylonjs/core/scene';

export const WEBGPU_BOOT_KEY = 'bell.webgpu.boot';

export type BootStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;

export interface BackendWish {
  webgpu: boolean;
  /** Why the wish was overridden (shown in diagnostics), or null. */
  note: string | null;
}

/** Saved switch + URL override (?webgpu=1/0) + the crash guard from the previous start. */
export function resolveBackendWish(
  saved: boolean,
  search: string,
  storage: BootStorage,
): BackendWish {
  const url = new URLSearchParams(search).get('webgpu');
  if (url === '0') return { webgpu: false, note: null };
  const forced = url === '1';
  let previous: string | null = null;
  try {
    previous = storage?.getItem(WEBGPU_BOOT_KEY) ?? null;
  } catch {
    previous = null;
  }
  if (!forced && saved && previous === 'pending') {
    return { webgpu: false, note: 'WebGPU вимкнено: попередній запуск не вдався' };
  }
  return { webgpu: forced || saved, note: null };
}

export function markWebGpuBoot(storage: BootStorage, state: 'pending' | 'ok' | null): void {
  try {
    if (state === null) storage?.removeItem(WEBGPU_BOOT_KEY);
    else storage?.setItem(WEBGPU_BOOT_KEY, state);
  } catch {
    // No storage: the guard simply does not apply.
  }
}

/** A WebGPU frame this long after the town first appeared proves the backend works. */
const WEBGPU_BOOT_PROOF_MS = 8000;

/** The loading screen can outlast the trial. A WebGL fallback proves nothing about WebGPU. */
export function observeWebGpuBoot(
  storage: BootStorage,
  isWebGPU: boolean,
  rendered: Scene['onAfterRenderObservable'],
  now: () => number = () => performance.now(),
) {
  if (!isWebGPU) {
    markWebGpuBoot(storage, null);
    return null;
  }
  let proveAt = Infinity;
  const observer = rendered.add(() => {
    if (now() < proveAt) return;
    observer.remove(true);
    markWebGpuBoot(storage, 'ok');
  });
  return {
    ready() {
      proveAt = now() + WEBGPU_BOOT_PROOF_MS;
    },
    dispose: () => observer.remove(true),
  };
}

let glslForced = false;

/**
 * Our material plugins and the fog include are GLSL only. Under WebGPU Babylon would build
 * StandardMaterial/PBR in WGSL and refuse the plugins, so every material is kept on GLSL and
 * Babylon converts it (glslang + twgsl, fetched by Babylon on first use). Same look, slower
 * first compile; internal hook, acceptable for an experimental mode.
 */
function forceGlslMaterials(): void {
  if (glslForced) return;
  glslForced = true;
  // GLSL lets texture2D sit in branches; WGSL rejects that unless uniformity analysis is off.
  WebGPUTintWASM.DisableUniformityAnalysis = true;
  const proto = Material.prototype as unknown as {
    _createUniformBuffer(this: { _forceGLSL: boolean }): void;
  };
  const original = proto._createUniformBuffer;
  proto._createUniformBuffer = function (this: { _forceGLSL: boolean }) {
    this._forceGLSL = true;
    original.call(this);
  };
}

export interface CreatedEngine {
  engine: Engine;
  /** Fallback reason when WebGPU was asked for and not used. */
  note: string | null;
}

/** WebGL2 engine with the game options. */
export function createWebGlEngine(canvas: HTMLCanvasElement, antialias: boolean): Engine {
  return new Engine(canvas, antialias, {
    powerPreference: 'high-performance',
    stencil: false,
    disableWebGL2Support: false,
  });
}

export async function createEngine(
  canvas: HTMLCanvasElement,
  antialias: boolean,
  wish: BackendWish,
): Promise<CreatedEngine> {
  if (!wish.webgpu) return { engine: createWebGlEngine(canvas, antialias), note: wish.note };
  let reason = 'WebGPU недоступний у цьому браузері';
  try {
    if (await WebGPUEngine.IsSupportedAsync) {
      forceGlslMaterials();
      const gpu = new WebGPUEngine(canvas, {
        antialias,
        powerPreference: 'high-performance',
        stencil: false,
      });
      await gpu.initAsync();
      // WebGPUEngine is an AbstractEngine, not an Engine; the WebGL-only calls in the app are
      // guarded (diagnostics, readPixels probe), the rest goes through the shared API.
      return { engine: gpu as unknown as Engine, note: null };
    }
  } catch (error) {
    reason = `WebGPU не запустився: ${error instanceof Error ? error.message : String(error)}`;
    console.error(reason);
  }
  return { engine: createWebGlEngine(canvas, antialias), note: reason };
}
