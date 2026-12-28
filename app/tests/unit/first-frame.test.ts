import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import type { Effect } from '@babylonjs/core/Materials/effect';
import { Scene } from '@babylonjs/core/scene';
import { renderFirstFrame, ShaderStartupError } from '../../src/render/first-frame';

function failedEffect(finished = true, restored = false): Effect {
  return {
    allFallbacksProcessed: () => finished,
    getCompilationError: () => 'ERROR: 0:44: cannot link shader',
    isReady: () => restored,
  } as Effect;
}

function fixture() {
  const part = { effect: failedEffect() };
  const mesh = { subMeshes: [part, part], isReady: () => false };
  const engine = { _compiledEffects: {} as Record<string, Effect>, isWebGPU: false };
  type Check = { isReady(): boolean };
  const checks = new Set<Check>();
  const scene = {
    meshes: [mesh],
    getEngine: () => engine,
    onReadyTimeoutDuration: 100,
    addIsReadyCheck: (check: Check) => checks.add(check),
    removeIsReadyCheck: (check: Check) => checks.delete(check),
  } as unknown as Scene;
  const poll = () => {
    for (const check of checks) check.isReady();
  };
  return { scene, engine, mesh, part, checks, poll };
}

test('rejects a failed shader still attached after the guard evicted it from the cache', async () => {
  const { scene, checks, poll } = fixture();
  const result = renderFirstFrame(scene, () => new Promise(() => {}));
  poll();
  await Promise.resolve();
  poll();
  await expect(result).rejects.toThrow(ShaderStartupError);
  expect(scene.onReadyTimeoutDuration).toBe(100);
  expect(checks.size).toBe(0);
});

test('rejects a failed shader blocking the WebGL effect cache even without a mesh', async () => {
  const { scene, engine, poll } = fixture();
  scene.meshes.length = 0;
  engine._compiledEffects.postprocess = failedEffect();
  const result = renderFirstFrame(scene, () => new Promise(() => {}));
  poll();
  await Promise.resolve();
  poll();
  await expect(result).rejects.toThrow('cannot link shader');
});

test('gives plugin retries their microtask, even when two effects fail with the same reason', async () => {
  const { scene, part, checks, poll } = fixture();
  await renderFirstFrame(scene, async () => {
    poll();
    poll();
    await Promise.resolve();
    part.effect = failedEffect();
    poll();
    await Promise.resolve();
    part.effect = failedEffect(false);
    poll();
    await Promise.resolve();
    poll();
    part.effect = failedEffect(true, true);
    poll();
    await Promise.resolve();
    poll();
  });
  expect(checks.size).toBe(0);
  expect(scene.onReadyTimeoutDuration).toBe(100);
});

test('ignores stale effects on a ready mesh or in the unused WebGPU cache', async () => {
  const { scene, mesh, engine, poll } = fixture();
  mesh.isReady = () => true;
  engine.isWebGPU = true;
  engine._compiledEffects.unused = failedEffect();
  await renderFirstFrame(scene, async () => {
    poll();
    await Promise.resolve();
    poll();
  });
});

test('a pending download can finish beyond Babylon’s callback timeout', async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const item = {};
  scene.addPendingData(item);
  scene.onReadyTimeoutDuration = 1;
  try {
    const ready = renderFirstFrame(scene, () => scene.whenReadyAsync());
    expect(scene.onReadyTimeoutDuration).toBe(0);
    scene.removePendingData(item);
    await ready;
    expect(scene.onReadyTimeoutDuration).toBe(1);
  } finally {
    engine.dispose();
  }
});
