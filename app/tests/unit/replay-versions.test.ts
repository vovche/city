import { describe, expect, test } from 'bun:test';
import { fitsMap, statusOf, sweep, type MapProbe } from '../../src/replay/compat';
import { createDetector, type Signals } from '../../src/replay/detect';
import { FORMAT, OLDEST_FORMAT, type ClipMeta } from '../../src/replay/types';

const meta = (extra: Partial<ClipMeta> = {}): ClipMeta => ({
  id: 'a',
  title: 'a',
  created: 1,
  starred: false,
  size: 1,
  seconds: 14,
  format: FORMAT,
  map: 'old',
  gzip: false,
  path: [[10, 20, 3]],
  ...extra,
});
const flat: MapProbe = { groundAt: () => 3, inBuilding: () => false };
const built: MapProbe = { groundAt: () => 3, inBuilding: () => true };

describe('replay versions', () => {
  test('a code release keeps everything playable', () => {
    expect(statusOf(meta(), 'old')).toBe('ok');
    expect(sweep([meta()], 'old', flat)).toEqual({ drop: [], update: [] });
  });

  test('a rebuilt map is checked along the recorded way', () => {
    expect(statusOf(meta(), 'new')).toBe('unchecked');
    const checked = sweep([meta()], 'new', flat).update[0]!;
    expect(statusOf(checked, 'new')).toBe('changed');
    expect(sweep([meta()], 'new', built).drop).toEqual(['a']);
    const kept = sweep([meta({ starred: true })], 'new', built);
    expect(kept.drop).toEqual([]);
    expect(statusOf(kept.update[0]!, 'new')).toBe('lost');
    expect(fitsMap([[0, 0, 9]], flat)).toBe(false);
  });

  test('before the town is loaded nothing is decided', () => {
    expect(sweep([meta()], 'new', null)).toEqual({ drop: [], update: [] });
  });

  test('a newer format survives a rollback, an older one goes unless starred', () => {
    const newer = meta({ format: FORMAT + 1 });
    expect(statusOf(newer, 'old')).toBe('newer');
    expect(sweep([newer], 'new', built).drop).toEqual([]);
    const old = meta({ format: OLDEST_FORMAT - 1 });
    expect(sweep([old], 'old', flat).drop).toEqual(['a']);
    expect(sweep([{ ...old, starred: true }], 'old', flat).drop).toEqual([]);
  });
});

describe('epic moments', () => {
  const base: Signals = {
    mode: 'car',
    x: 0,
    y: 0,
    z: 0,
    speed: 0,
    slide: 0,
    height: 0,
    grounded: true,
    impact: null,
    wrecked: false,
    detained: false,
    stars: 0,
  };
  const run = (samples: Partial<Signals>[]): string[] => {
    const detector = createDetector();
    return samples.flatMap((s, i) => detector.step({ ...base, x: i, ...s }, i / 15));
  };
  const many = (n: number, s: Partial<Signals>): Partial<Signals>[] => Array(n).fill(s);

  test('crash, jump, drift and chase', () => {
    expect(run([...many(10, { speed: 15 }), { speed: 2 }])).toEqual(['crash']);
    expect(run([...many(30, { speed: 8 })])).toEqual([]);
    expect(run([...many(10, { height: 2 }), {}])).toEqual(['jump']);
    expect(run([...many(30, { speed: 12, slide: 0.8 }), { speed: 12 }])).toEqual(['drift']);
    expect(run(many(140, { speed: 10, stars: 3 }))).toEqual(['chase']);
  });

  test('knockouts, arrest, helicopter and falls; no crash from a teleport', () => {
    expect(run([{}, { impact: 'train' }, { impact: 'train' }])).toEqual(['wasted']);
    expect(run([{}, { detained: true }])).toEqual(['arrest']);
    expect(run([{ mode: 'heli' }, { mode: 'heli', wrecked: true }])).toEqual(['heli']);
    const foot = { mode: 'foot' as const };
    expect(
      run([
        { ...foot, y: 9 },
        { ...foot, y: 9, grounded: false },
        { ...foot, y: 0 },
      ]),
    ).toEqual(['fall']);
    expect(run([...many(5, { speed: 20 }), { x: 900, speed: 0 }])).toEqual([]);
  });
});
