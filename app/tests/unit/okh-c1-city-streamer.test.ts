import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CityStreamer,
  RETRY_BASE_MS,
  STARVATION_MS,
  type CityStreamerOptions,
} from '../../src/app/city-streamer';
import {
  capTuningToViewDistance,
  DEFAULT_TUNING,
  type StreamTuning,
  type TileInfo,
  type TileVariant,
} from '../../src/app/stream-policy';

const tuning = { ...DEFAULT_TUNING, maxConcurrent: 1 };
const tile = (id: string, x: number): TileInfo => ({ id, centre: [x, 0], hasFar: true });

interface Harness {
  streamer: CityStreamer;
  calls: string[];
  live: Map<string, TileVariant>;
  frameMs: { value: number };
  tick(nowMs: number): Promise<void>;
}

function harness(
  tiles: TileInfo[],
  options: {
    initial?: [string, TileVariant][];
    load?: (id: string, variant: TileVariant) => boolean;
    getTuning?: () => StreamTuning;
    stepM?: number;
    onComplete?: () => void;
  } = {},
): Harness {
  const calls: string[] = [];
  const live = new Map<string, TileVariant>(options.initial ?? []);
  const frameMs = { value: 0 };
  const streamerOptions: CityStreamerOptions = {
    tiles,
    initialLoaded: new Map(options.initial ?? []),
    getPosition: () => ({ x: 0, z: 0 }),
    load: async (id, variant) => {
      calls.push(`load ${id} ${variant}`);
      const ok = options.load ? options.load(id, variant) : true;
      if (ok) live.set(id, variant);
      return ok;
    },
    unload: id => {
      calls.push(`unload ${id}`);
      live.delete(id);
    },
    tuning,
    ...(options.stepM !== undefined ? { stepM: options.stepM } : {}),
    ...(options.getTuning ? { getTuning: options.getTuning } : {}),
    ...(options.onComplete ? { onComplete: options.onComplete } : {}),
    tickMs: 100,
    yieldFrame: () => Promise.resolve(),
    getLastFrameMs: () => frameMs.value,
  };
  const streamer = new CityStreamer(streamerOptions);
  return {
    streamer,
    calls,
    live,
    frameMs,
    tick: async nowMs => {
      streamer.update(nowMs);
      await new Promise(resolve => setTimeout(resolve, 0));
    },
  };
}

describe('H3: a slow frame is a budget, not a switch', () => {
  const loads = (h: Harness) => h.calls.filter(c => c.startsWith('load')).length;

  test('imports nothing right after a hitch, but one import goes through after STARVATION_MS', async () => {
    const h = harness([tile('a', 100), tile('b', 200), tile('c', 300)]);
    await h.tick(0); // healthy first tick loads one tile
    expect(loads(h)).toBe(1);
    h.frameMs.value = 100;
    await h.tick(500);
    await h.tick(STARVATION_MS - 1);
    expect(loads(h)).toBe(1);
    await h.tick(STARVATION_MS + 10);
    expect(loads(h)).toBe(2);
  });

  test('a device stuck at 1 FPS keeps streaming at least one tile per STARVATION_MS', async () => {
    const tiles = ['a', 'b', 'c', 'd'].map((id, i) => tile(id, 100 * (i + 1)));
    const h = harness(tiles);
    h.frameMs.value = 1000;
    let now = 0;
    // 1 FPS: a tick attempt every second for ten seconds
    for (let i = 0; i < 10; i++) await h.tick((now += 1000));
    expect(loads(h)).toBeGreaterThanOrEqual(4);
  });
});

describe('getTuning is re-read on every tick (quality switches apply live)', () => {
  test('worldComplete waits for the reachable buffer even when a region tile is 1840 m wide', async () => {
    let completions = 0;
    const h = harness([tile('near', 1300), tile('edge', 3000), tile('beyond', 3200)], {
      stepM: 1840,
      getTuning: () => capTuningToViewDistance(tuning, 3000),
      onComplete: () => completions++,
    });
    await h.tick(0);
    expect(completions).toBe(0);
    await h.tick(100);
    expect(h.calls).toEqual(['load near near', 'load edge far']);
    expect(completions).toBe(1);
    await h.tick(200);
    expect(completions).toBe(1);
  });

  test('a tuning shrunk between ticks unloads what the new radii no longer want', async () => {
    let live = { ...tuning, farRadius: 4200, unloadFar: 5200 };
    const h = harness([tile('a', 2000)], {
      initial: [['a', 'far']],
      getTuning: () => live,
    });
    await h.tick(0); // 2000 m is inside the wide far radius: the far tile stays
    expect(h.calls).toEqual([]);
    expect(h.live.get('a')).toBe('far');
    // Quality drop caps the radii (capTuningToViewDistance): 2000 m is now
    // past unloadFar, so the very next tick must drop the tile.
    live = { ...tuning, nearRadius: 900, farRadius: 1200, unloadNear: 1200, unloadFar: 1600 };
    await h.tick(100);
    expect(h.calls).toEqual(['unload a']);
    expect(h.live.has('a')).toBe(false);
  });

  test('the per-tick load limit comes from the live tuning, not the static options.tuning', async () => {
    // The static tuning in this harness carries maxConcurrent 1; reverting `run` to
    // `options.tuning.maxConcurrent` would keep loading one tile per tick after the
    // live quality switch raises the limit, and this test would catch it.
    let live = { ...tuning, maxConcurrent: 1 };
    const h = harness([tile('a', 100), tile('b', 200), tile('c', 300)], { getTuning: () => live });
    const loads = () => h.calls.filter(c => c.startsWith('load')).length;
    await h.tick(0);
    expect(loads()).toBe(1);
    live = { ...live, maxConcurrent: 3 };
    await h.tick(100);
    expect(loads()).toBe(3);
  });

  test('nearComplete (and onComplete) re-read the live near radius', async () => {
    let completions = 0;
    let live = { ...tuning, nearRadius: 2500, farRadius: 4200, unloadFar: 5200 };
    const h = harness([tile('a', 100), tile('b', 200)], {
      getTuning: () => live,
      onComplete: () => {
        completions += 1;
      },
    });
    await h.tick(0); // only 'a' loads (maxConcurrent 1); 'b' at 200 m is inside the wide near zone
    expect(h.live.get('a')).toBe('near');
    expect(completions).toBe(0);
    // The live near radius shrinks past 'b': the loaded set is now near-complete.
    live = { ...live, nearRadius: 150 };
    await h.tick(100);
    expect(completions).toBe(1);
    await h.tick(200);
    expect(completions).toBe(1); // latched: onComplete fires once
  });

  test('production wiring: streaming.ts feeds the streamer the view-capped live tuning', () => {
    // No app-level harness reaches this path; a grep-guard is the witness until one does.
    // Removing the cap in streaming.ts (leaving a static ?radius= tuning) would keep every
    // streamer unit green while streaming the 4200 m ring on low.
    const src = readFileSync(join(import.meta.dir, '../../src/app/streaming.ts'), 'utf8');
    expect(src).toContain('tuning: getTuning(),');
    expect(src).toContain('getTuning,');
    expect(src).toContain(
      'const getTuning = () => cityStreamTuning(s.params, s.quality.get(), s.quality.viewDistance());',
    );
  });
});

describe('H2: only the batch is swapped, old variant kept until its turn', () => {
  test('far tiles that must become near are not all dropped in one tick', async () => {
    const tiles = [tile('a', 100), tile('b', 200), tile('c', 300)];
    const h = harness(tiles, {
      initial: [
        ['a', 'far'],
        ['b', 'far'],
        ['c', 'far'],
      ],
    });
    await h.tick(0);
    expect(h.calls).toEqual(['load a near']);
    expect(h.live.has('b')).toBe(true);
    expect(h.live.has('c')).toBe(true);
    expect(h.live.get('a')).toBe('near');
  });
});

describe('H6: failures retry with growing pauses, the old variant stays', () => {
  test('a failed near upgrade leaves the far tile in place and retries later', async () => {
    let online = false;
    const h = harness([tile('a', 100)], {
      initial: [['a', 'far']],
      load: (_id, variant) => variant === 'far' || online,
    });
    await h.tick(0);
    expect(h.live.get('a')).toBe('far');
    await h.tick(100);
    await h.tick(200);
    // third failure sets the tile aside
    expect(h.live.get('a')).toBe('far');
    const attempts = () => h.calls.filter(c => c === 'load a near').length;
    expect(attempts()).toBe(3);
    await h.tick(300);
    expect(attempts()).toBe(3);
    online = true;
    await h.tick(200 + RETRY_BASE_MS + 10);
    expect(attempts()).toBe(4);
    expect(h.live.get('a')).toBe('near');
  });

  test('the pause doubles after each round of failures', async () => {
    const h = harness([tile('a', 100)], { load: () => false });
    let now = 0;
    const attempts = () => h.calls.filter(c => c.startsWith('load a')).length;
    for (let i = 0; i < 3; i++) await h.tick((now += 100));
    expect(attempts()).toBe(3);
    now += RETRY_BASE_MS + 1;
    for (let i = 0; i < 3; i++) await h.tick((now += 100));
    expect(attempts()).toBe(6);
    // second pause is 2x: nothing after one base period
    await h.tick((now += RETRY_BASE_MS + 1));
    expect(attempts()).toBe(6);
    await h.tick((now += RETRY_BASE_MS + 1));
    expect(attempts()).toBe(7);
  });
});

describe('demand at publication', () => {
  function staged(x: number, initial: TileVariant, second = false) {
    const focus = { x: 0, z: 0 };
    const calls: string[] = [];
    const state = { tuning: DEFAULT_TUNING, fail: false, visible: initial, complete: false };
    const streamer = new CityStreamer({
      tiles: second ? [tile('a', x), tile('b', x + 1)] : [tile('a', x)],
      initialLoaded: new Map([['a', initial]]),
      getPosition: () => focus,
      tuning,
      getTuning: () => state.tuning,
      tickMs: 100,
      yieldFrame: async () => {},
      unload: id => calls.push('unload ' + id),
      onComplete: () => {
        state.complete = true;
      },
      load: async (id, variant, current) => {
        calls.push(id + ' ' + variant);
        await Promise.resolve();
        if (current && !current()) return 'superseded' as const;
        if (state.fail) return false;
        state.visible = variant;
        return true;
      },
    });
    async function tick(ms: number, moveTo = focus.x) {
      streamer.update(ms);
      focus.x = moveTo;
      for (let i = 0; i < 10; i++) await Promise.resolve();
    }
    return { state, focus, calls, streamer, tick };
  }

  test('three stale promotions neither publish nor consume retries or clear a real failure', async () => {
    const h = staged(900, 'far');
    h.state.fail = true;
    await h.tick(0);
    h.state.fail = false;
    for (const ms of [100, 200, 300]) {
      await h.tick(ms, -4000);
      h.focus.x = 0;
    }
    expect(h.state.visible).toBe('far');
    expect(h.streamer.stats().far).toBe(1);
    expect(h.state.complete).toBe(false);
    h.state.fail = true;
    await h.tick(400);
    await h.tick(500);
    await h.tick(600);
    expect(h.calls).toEqual(Array(6).fill('a near'));
    h.state.fail = false;
    await h.tick(500 + RETRY_BASE_MS);
    expect(h.state.visible).toBe('near');
  });

  test('return into the hold band cancels a downgrade, moving back out permits it', async () => {
    const h = staged(3200, 'near');
    await h.tick(0, 300);
    expect(h.state.visible).toBe('near');
    expect(h.streamer.stats().near).toBe(1);
    h.focus.x = 0;
    await h.tick(100);
    expect(h.state.visible).toBe('far');
  });

  test('acceleration past 45 km/h does not cancel an active promotion', async () => {
    const h = staged(1100, 'far');
    await h.tick(0, 20);
    expect(h.state.visible).toBe('near');
  });

  test('prefetch retains the planned heading until a reversal', async () => {
    const h = staged(2000, 'far');
    await h.tick(0);
    h.focus.x = 1;
    await h.tick(100, -2);
    expect(h.calls).toEqual(['a near']);
    expect(h.state.visible).toBe('far');
    h.focus.x = 2;
    await h.tick(200);
    expect(h.state.visible).toBe('near');
  });

  test('paused revision drains preparation, skips stale queue and excludes new ticks', async () => {
    const h = staged(900, 'far', true);
    h.streamer.update(0);
    h.focus.x = 9000;
    await h.streamer.withPaused(async () => {
      h.streamer.update(200);
      h.calls.push('revision');
    });
    expect(h.calls).toEqual(['a near', 'revision']);
    expect(h.state.visible).toBe('far');
  });

  test('pause finishes both still wanted loads before switching revisions', async () => {
    const h = staged(900, 'far', true);
    h.streamer.update(0);
    await h.streamer.withPaused(async () => {
      expect(h.streamer.stats().near).toBe(2);
      h.calls.push('revision');
    });
    expect(h.calls).toEqual(['a near', 'b near', 'revision']);
  });

  test('live quality can cancel a queued and an active load', async () => {
    const h = staged(3200, 'near', true);
    const batch = h.tick(0);
    h.state.tuning = capTuningToViewDistance(tuning, 2000);
    await batch;
    expect(h.calls).toEqual(['a far']);
    expect(h.state.visible).toBe('near');
  });

  test('stop invalidates hidden work and queued requests', async () => {
    const h = staged(900, 'far', true);
    const batch = h.tick(0);
    h.streamer.stop();
    await batch;
    await h.tick(200);
    expect(h.calls).toEqual(['a near']);
    expect(h.state.visible).toBe('far');
  });
});
