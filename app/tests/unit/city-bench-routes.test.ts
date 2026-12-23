import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Page } from 'playwright-core';
import { RUN_TIMEOUT_MS, type Settings } from '../../tools/city-bench-options';
import { runRoutes } from '../../tools/city-bench-routes';

function fixture(mode: 'ready' | 'deferred' | 'stuck') {
  const counts: number[] = [];
  let recordings = 0;
  const pose = { x: 0, z: 0 };
  const stats = { drawCalls: 1, meshes: 1, triangles: 1, textures: 1 };
  const page = {
    async waitForFunction() {
      if (mode === 'deferred') throw new Error('near tile timeout');
    },
    async waitForTimeout() {},
    async screenshot() {},
    async evaluate(_fn: unknown, arg: unknown) {
      if (typeof arg === 'boolean') return;
      if (typeof arg === 'object' && arg && 'ms' in arg) {
        recordings++;
        return { deltas: [16], stats: [stats], path: [pose] };
      }
      if (arg === 0) return [];
      if (arg && typeof arg === 'object') return;
      // No-argument calls per point: error count, two poses, stats.
      if (typeof arg === 'number' || step === 4) {
        step = 0;
        counts.push(Number(arg));
        if (mode === 'stuck') return new Promise(() => {});
        return [2, 4];
      }
      return [0, pose, pose, stats][step++];
    },
  };
  let step = 0;
  async function run() {
    const screenshotDir = mkdtempSync(join(tmpdir(), 'city-routes-'));
    try {
      return await runRoutes(
        page as unknown as Page,
        { seconds: 1, settleSeconds: 0, screenshotDir } as Settings,
      );
    } finally {
      rmSync(screenshotDir, { recursive: true, force: true });
    }
  }
  return {
    run,
    counts,
    get recordings() {
      return recordings;
    },
  };
}

test('all five routes measure forced readback', async () => {
  const bench = fixture('ready');
  const runs = await bench.run();
  expect(bench.counts).toEqual([20, 20, 20, 20, 20]);
  expect(runs.map(run => run.id)).toEqual(['center', 'station', 'panel', 'cathedral', 'edge']);
  expect(runs.map(run => run.costMs.p50)).toEqual([3, 3, 3, 3, 3]);
});

test('near tile timeout stops before recording or readback', async () => {
  const bench = fixture('deferred');
  await expect(bench.run()).rejects.toThrow('near tile timeout');
  expect(bench.recordings).toBe(0);
  expect(bench.counts).toEqual([]);
});

test('stuck readback expires its one-shot timer', async () => {
  const bench = fixture('stuck');
  const original = globalThis.setTimeout;
  const delays: number[] = [];
  let pending = false;
  globalThis.setTimeout = ((callback: () => void, ms: number) => {
    if (!bench.counts.length) return original(callback, ms);
    delays.push(ms);
    pending = true;
    queueMicrotask(() => {
      pending = false;
      callback();
    });
    return 0;
  }) as unknown as typeof setTimeout;
  try {
    const guard = new Promise<never>((_, reject) =>
      setImmediate(() => reject(new Error('missing deadline'))),
    );
    await expect(Promise.race([bench.run(), guard])).rejects.toThrow('measureFrames center');
    expect(delays).toEqual([RUN_TIMEOUT_MS]);
    expect(pending).toBe(false);
  } finally {
    globalThis.setTimeout = original;
  }
});
