import type { Effect } from '@babylonjs/core/Materials/effect';
import type { Scene } from '@babylonjs/core/scene';
import { firstShaderErrorLine } from './shader-guard';

/** The classic scene cannot become ready, even after the driver's and the game's retries. */
export class ShaderStartupError extends Error {}

function failed(effect: Effect | null | undefined): effect is Effect {
  return !!effect?.allFallbacksProcessed() && !!effect.getCompilationError() && !effect.isReady();
}

/** Babylon waits for the entire effect cache. The guard evicts failures there, but a mesh may
 * still be waiting for the rejected effect after all its own fallbacks were exhausted. */
function blockingEffect(scene: Scene): Effect | null {
  const engine = scene.getEngine();
  if (!engine.isWebGPU) {
    const { _compiledEffects } = engine as unknown as { _compiledEffects: Record<string, Effect> };
    for (const key in _compiledEffects) {
      const effect = _compiledEffects[key];
      if (failed(effect)) return effect;
    }
  }
  for (const mesh of scene.meshes) {
    for (const part of mesh.subMeshes ?? []) {
      const effect = part.effect;
      if (failed(effect) && !mesh.isReady(true) && part.effect === effect) return effect;
    }
  }
  return null;
}

/** Keep Babylon's own readiness checks, including pending assets. Its default two-minute timeout
 * forgets the callback forever. A slow connection can still finish, so wait for an actual failure. */
export async function renderFirstFrame(scene: Scene, render: () => Promise<void>): Promise<void> {
  let previous: Effect | null = null;
  let stop!: (error: ShaderStartupError) => void;
  const blocked = new Promise<never>((_, reject) => {
    stop = reject;
  });
  const check = {
    isReady() {
      // The guard drops failed plugin effects in a microtask. Check the same effect again on
      // Babylon's next pass, even when the plain shader reports exactly the same error text.
      const current = blockingEffect(scene);
      if (current && previous === current)
        stop(new ShaderStartupError(firstShaderErrorLine(current.getCompilationError())));
      if (current)
        queueMicrotask(() => {
          previous = current;
        });
      else previous = null;
      return true;
    },
  };
  const timeout = scene.onReadyTimeoutDuration;
  scene.onReadyTimeoutDuration = 0;
  scene.addIsReadyCheck(check);
  try {
    await Promise.race([render(), blocked]);
  } finally {
    scene.removeIsReadyCheck(check);
    scene.onReadyTimeoutDuration = timeout;
  }
}
