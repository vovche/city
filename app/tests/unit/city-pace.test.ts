import { describe, expect, test } from 'bun:test';
import type { PaceFeature } from '../../src/render/pace/features';
import { createFrameMeter, displayOf } from '../../src/render/pace/frame-meter';
import { createGovernor } from '../../src/render/pace/governor';
import { buildLadder, divisorFor, pixelsAt, stepAt } from '../../src/render/pace/ladder';
import { pickTier, TIERS, tierFor, type MachineFacts } from '../../src/render/pace/machine-tier';

const HZ60 = 1000 / 60;
const HZ120 = 1000 / 120;
const feature = (name: string, priority: number, steps = 1, savesMs = 1): PaceFeature => ({
  name,
  priority,
  steps,
  savesMs,
  apply: () => undefined,
});
const GRASS = feature('grass', 10);
const TREES = feature('trees', 60, 2);

/** A repeatable noise between 0 and 1. */
function noise(seed = 7): () => number {
  let state = seed;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

/** Plays windows on a machine whose frame costs `cost(minute)` at the full picture. */
function play(
  cost: (window: number) => number,
  { windows = 300, displayMs = HZ60, frameMs = 16, patience = 6, jitter = 0.05 } = {},
) {
  const { rungs, divisor } = buildLadder([GRASS, TREES], displayMs, frameMs);
  const governor = createGovernor({ patience });
  governor.setRungs(rungs, divisor);
  const random = noise();
  const levels: number[] = [];
  let changes = 0;
  for (let i = 0; i < windows; i++) {
    let now = cost(i);
    for (let k = 0; k < governor.level; k++) now = rungs[k]!.after(now);
    now *= 1 + (random() - 0.5) * 2 * jitter;
    const late = now > displayMs * governor.divisor ? 1 : 0;
    if (governor.judge({ costMs: now, displayMs, late })) changes++;
    levels.push(governor.level);
  }
  return { rungs, governor, levels, changes };
}

describe('governor', () => {
  test('a machine with room keeps the whole picture', () => {
    expect(play(() => 9).changes).toBe(0);
  });

  test('a slow machine gives up grass first and settles', () => {
    const { rungs, levels, changes } = play(() => 21);
    expect(rungs[0]!.name).toBe('grass');
    expect(levels.at(-1)!).toBeGreaterThan(1);
    // Down in a few steps, then at most a few tries upwards in ten minutes.
    expect(changes).toBeLessThan(levels.at(-1)! + 8);
    expect(new Set(levels.slice(-60)).size).toBeLessThanOrEqual(2);
  });

  test('a cost at the very limit does not make it swing', () => {
    for (let cost = 14; cost < 26; cost += 0.5)
      expect(play(() => cost, { jitter: 0.12 }).changes).toBeLessThan(18);
  });

  test('a phone that heats up goes down and comes back when it is cool', () => {
    const { levels } = play(i => (i < 60 ? 11 : i < 160 ? 24 : 9), { windows: 700 });
    expect(levels[59]).toBe(0);
    expect(levels[159]!).toBeGreaterThan(2);
    expect(levels.at(-1)!).toBe(0);
  });

  test('late frames of a cheap picture are the fault of others', () => {
    const governor = createGovernor({ patience: 5 });
    const { rungs, divisor } = buildLadder([GRASS], HZ60, 16);
    governor.setRungs(rungs, divisor);
    for (let i = 0; i < 50; i++) governor.judge({ costMs: 5, displayMs: HZ60, late: 0.8 });
    expect(governor.level).toBe(0);
  });

  test('30 fps is the last resort, 60 the first on a fast display', () => {
    const fast = play(() => 12, { displayMs: HZ120, frameMs: 6 });
    expect(fast.rungs[0]!.name).toBe('60 fps');
    expect(fast.governor.level).toBe(1);
    expect(fast.governor.divisor).toBe(2);
    const slow = play(() => 90);
    expect(slow.rungs.at(-1)!.name).toBe('30 fps');
    expect(slow.governor.divisor).toBe(2);
  });
});

describe('ladder', () => {
  const { rungs } = buildLadder([TREES, GRASS], HZ60, 16);
  test('each step of a feature and of the resolution lies on its rung', () => {
    expect(rungs.map(({ name }) => name)).toEqual([
      'grass',
      'pixels 0.85',
      'pixels 0.72',
      'trees',
      'trees',
      'pixels 0.6',
      '30 fps',
    ]);
    expect(pixelsAt(rungs, 0)).toBe(1);
    expect(pixelsAt(rungs, 3)).toBe(0.72);
    expect(stepAt(rungs, 1, GRASS)).toBe(1);
    expect(stepAt(rungs, 5, TREES)).toBe(2);
  });
  test('a weak phone starts at an even 30 on every display', () => {
    expect(divisorFor(33, HZ60)).toBe(2);
    expect(divisorFor(33, 1000 / 90)).toBe(3);
    expect(divisorFor(33, HZ120)).toBe(4);
    expect(buildLadder([], HZ60, 33).rungs.some(({ name }) => name === '30 fps')).toBe(false);
  });
});

describe('frame meter', () => {
  test('knows the display behind noisy intervals', () => {
    expect(displayOf(16.4)).toBeCloseTo(HZ60);
    expect(displayOf(8.5)).toBeCloseTo(HZ120);
    expect(displayOf(40)).toBeCloseTo(HZ60);
    expect(displayOf(0)).toBeCloseTo(HZ60);
  });
  test('refreshes in a hurry after a stall are not a faster display', () => {
    const meter = createFrameMeter();
    let now = 0;
    // A quarter of the refreshes come 3 ms after the last one, as on a machine with other work.
    for (let i = 0; i < 1000; i++) meter.refresh((now += i % 4 ? HZ60 * 1.2 : 3));
    expect(meter.displayMs).toBeCloseTo(HZ60);
    for (let i = 0; i < 300; i++) meter.refresh((now += HZ120));
    expect(meter.displayMs).toBeCloseTo(HZ120);
    for (let i = 0; i < 500; i++) meter.refresh((now += HZ60));
    expect(meter.displayMs).toBeCloseTo(HZ60);
  });
  test('a window tells cost, display and late frames', () => {
    const meter = createFrameMeter();
    let now = 1000;
    let window = null;
    for (let i = 0; i < 400 && !window; i++) {
      now += i % 10 ? HZ120 : HZ120 * 3;
      meter.refresh(now);
      meter.frame(now, 3, 1);
      meter.gpu(5);
      window = meter.take(now);
    }
    expect(window!.costMs).toBe(5);
    expect(window!.displayMs).toBeCloseTo(HZ120);
    expect(window!.late).toBeCloseTo(0.1, 1);
  });
  test('a pause does not count', () => {
    const meter = createFrameMeter();
    meter.frame(1000, 3, 1);
    meter.frame(1016, 3, 1);
    meter.frame(9000, 3, 1);
    expect(meter.take(9001)).toBeNull();
  });
});

describe('machine tier', () => {
  const facts = (gpu: string, more: Partial<MachineFacts> = {}): MachineFacts => ({
    gpu,
    touch: false,
    memoryGb: 8,
    threads: 8,
    pixelRatio: 1,
    ...more,
  });
  const phone = (gpu: string, memoryGb: number | null = 8) =>
    pickTier(facts(gpu, { touch: true, memoryGb })).name;
  test('phones', () => {
    expect(phone('Adreno (TM) 610', 4)).toBe('weakPhone');
    expect(phone('Adreno (TM) 740')).toBe('phone');
    expect(phone('Mali-G52', 4)).toBe('weakPhone');
    expect(phone('Mali-G78')).toBe('phone');
    expect(phone('Mali-G715')).toBe('phone');
    expect(phone('Apple GPU', null)).toBe('phone');
    expect(phone('Adreno (TM) 740', 2)).toBe('weakPhone');
  });
  test('computers', () => {
    expect(pickTier(facts('ANGLE (NVIDIA, NVIDIA GeForce RTX 4060)')).name).toBe('desktop');
    expect(pickTier(facts('ANGLE (Intel, Intel(R) UHD Graphics 630)')).name).toBe('laptop');
    expect(pickTier(facts('')).name).toBe('laptop');
  });
  test('the choice of the player changes the picture, not the limits of the machine', () => {
    const wished = tierFor(TIERS.weakPhone, 'medium');
    expect(wished.quality).toBe('medium');
    expect(wished.pagesMb).toBe(TIERS.weakPhone.pagesMb);
    expect(tierFor(TIERS.desktop, 'low').surfacePixels).toBe(512);
    expect(tierFor(TIERS.laptop, 'medium')).toBe(TIERS.laptop);
  });
});
