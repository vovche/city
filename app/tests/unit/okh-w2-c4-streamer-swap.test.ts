// OKH-W2-C4: the streamer never leaves a tile without a variant while it swaps near <-> far.
import { describe, expect, test } from 'bun:test';
import { CityStreamer } from '../../src/app/city-streamer';
import { DEFAULT_TUNING, type TileVariant } from '../../src/app/stream-policy';

function run(failNear: boolean) {
  const live = new Map<string, TileVariant>([['a', 'far']]);
  const frames: string[] = [];
  /** Called at every point a frame could render: after each streamer step. */
  const sample = (label: string): void => {
    frames.push(`${label}:${live.has('a') ? live.get('a') : 'NONE'}`);
  };
  const streamer = new CityStreamer({
    tiles: [{ id: 'a', centre: [100, 0], hasFar: true }],
    initialLoaded: new Map(live),
    getPosition: () => ({ x: 0, z: 0 }),
    load: async (id, variant) => {
      sample('import-start');
      await Promise.resolve();
      sample('import-end');
      if (failNear) return false;
      live.set(id, variant);
      return true;
    },
    unload: id => {
      sample('unload');
      live.delete(id);
    },
    tuning: { ...DEFAULT_TUNING, maxConcurrent: 1 },
    tickMs: 100,
    yieldFrame: () => {
      sample('frame');
      return Promise.resolve();
    },
  });
  return { streamer, frames, live };
}

describe('W2-C4: no frame without a tile variant', () => {
  test('upgrade far -> near keeps the far variant until the near one is in', async () => {
    const { streamer, frames, live } = run(false);
    streamer.update(0);
    await new Promise(resolve => setTimeout(resolve, 5));
    expect(frames.length).toBeGreaterThan(0);
    expect(frames.some(f => f.endsWith('NONE'))).toBe(false);
    expect(frames).not.toContain('unload:far');
    expect(live.get('a')).toBe('near');
    expect(streamer.stats().near).toBe(1);
  });

  test('a failed upgrade never drops the far variant', async () => {
    const { streamer, frames, live } = run(true);
    streamer.update(0);
    await new Promise(resolve => setTimeout(resolve, 5));
    expect(frames.some(f => f.endsWith('NONE'))).toBe(false);
    expect(frames.some(f => f.startsWith('unload'))).toBe(false);
    expect(live.get('a')).toBe('far');
    expect(streamer.stats().far).toBe(1);
  });
});
