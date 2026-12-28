import { afterEach, describe, expect, test } from 'bun:test';
import {
  boxDistance,
  edgeDistance,
  fitFar,
  PAGE_REACH,
  planPages,
  roadDistance,
  tileBounds,
  type PageFocus,
  type PageTile,
} from '../../src/app/page-policy';
import { createPageStreamer, type PageStreamer } from '../../src/app/page-streamer';
import { firstPages, pageWorkerCount, START_VIEW_M } from '../../src/app/page-tiles';
import { tierFor, TIERS } from '../../src/render/pace/machine-tier';
import type { TileVariant } from '../../src/render/world';

const SIZE = 920;
/** 11 x 11 tiles, the middle one around 0, 0. */
const tiles: PageTile[] = [];
for (let i = -5; i <= 5; i++)
  for (let j = -5; j <= 5; j++)
    tiles.push({
      id: `${i}_${j}`,
      bounds: [(i - 0.5) * SIZE, (j - 0.5) * SIZE, (i + 0.5) * SIZE, (j + 0.5) * SIZE],
    });
const boundsOf = (id: string) => tiles.find(tile => tile.id === id)!.bounds;
const focusAt = (x: number, z: number, more: Partial<PageFocus> = {}): PageFocus => ({
  x,
  z,
  height: 0,
  vx: 0,
  vz: 0,
  lookX: 0,
  lookZ: 0,
  ...more,
});
const NOTHING = new Map<string, TileVariant>();
const MEDIUM = PAGE_REACH.medium;

describe('policy', () => {
  test('a second tile worker needs six reported threads on any machine', () => {
    for (const tier of Object.values(TIERS)) {
      expect(pageWorkerCount(tier)).toBe(1);
      expect(pageWorkerCount(tier, 5)).toBe(1);
      expect(pageWorkerCount(tier, 6)).toBe(2);
      expect(pageWorkerCount(tier, 9)).toBe(2);
    }
  });

  test('only desktops with ten or more threads use three workers, at any quality', () => {
    expect(pageWorkerCount(TIERS.desktop, 10)).toBe(3);
    expect(pageWorkerCount(tierFor(TIERS.desktop, 'low'), 32)).toBe(3);
    for (const tier of [TIERS.weakPhone, TIERS.phone, TIERS.laptop])
      expect(pageWorkerCount(tierFor(tier, 'high'), 16)).toBe(2);
  });

  test('the whole loading radius starts together at the central parking spot', () => {
    // The parking spot relative to the centre of its 920 m tile.
    const start = focusAt(577.15 - SIZE / 2, 360.1 - SIZE / 2);
    const wanted = tiles.filter(
      ({ bounds }) => boxDistance(bounds, start.x, start.z) <= START_VIEW_M,
    );
    expect(wanted).toHaveLength(8);
    const plan = planPages(tiles, NOTHING, start, PAGE_REACH.high).load;
    const early = firstPages(tiles, start, PAGE_REACH.high, 3, true);
    expect(early).toEqual(plan.slice(0, 8));
    expect(early.map(tile => tile.id).sort()).toEqual(wanted.map(tile => tile.id).sort());
    for (const workers of [1, 2])
      expect(firstPages(tiles, start, PAGE_REACH.high, workers, true)).toEqual(plan.slice(0, 6));
    expect(firstPages(tiles, start, PAGE_REACH.high, 3, false)).toEqual(plan.slice(0, 6));
  });

  test('keep the usual head start near a corner and bound it on denser maps', () => {
    const corner = focusAt(SIZE / 2, SIZE / 2);
    expect(firstPages(tiles, corner, MEDIUM, 3, true)).toHaveLength(6);
    const dense = tiles.map(({ id, bounds: [x0, z0, x1, z1] }) => ({
      id,
      bounds: [x0 / 2, z0 / 2, x1 / 2, z1 / 2] as const,
    }));
    expect(firstPages(dense, corner, MEDIUM, 3, true)).toHaveLength(9);
  });

  test('distances count to the rectangle', () => {
    expect(boxDistance([0, 0, 10, 10], 5, 5)).toBe(0);
    expect(boxDistance([0, 0, 10, 10], 13, 14)).toBe(5);
  });

  test('the tile under the player comes first and in detail', () => {
    const { load, drop } = planPages(tiles, NOTHING, focusAt(0, 0), MEDIUM);
    expect(load[0]).toMatchObject({ id: '0_0', variant: 'near' });
    expect(load.filter(({ variant }) => variant === 'near')).toHaveLength(1);
    expect(load.every(({ id }) => boxDistance(boundsOf(id), 0, 0) <= MEDIUM.far)).toBe(true);
    expect(drop).toEqual([]);
  });

  test('at 90 km/h the detail ahead is asked for hundreds of metres before', () => {
    const x = SIZE / 2 - 500;
    const wants = (vx: number): boolean =>
      planPages(tiles, NOTHING, focusAt(x, 0, { vx }), MEDIUM).load.some(
        ({ id, variant }) => id === '1_0' && variant === 'near',
      );
    expect(wants(0)).toBe(false);
    expect(wants(25)).toBe(true);
    expect(wants(-25)).toBe(false);
    expect(roadDistance(boundsOf('1_0'), focusAt(x, 0, { vx: 25 }))).toBeLessThan(MEDIUM.near);
  });

  test('what the camera sees goes before what lies behind it', () => {
    const { load } = planPages(tiles, NOTHING, focusAt(0, 0, { lookX: 1 }), MEDIUM);
    const at = (id: string): number => load.findIndex(tile => tile.id === id);
    expect(at('1_0')).toBeLessThan(at('-1_0'));
    expect(at('2_0')).toBeLessThan(at('-2_0'));
  });

  test('standing on a border swaps nothing back and forth', () => {
    const shown = new Map<string, TileVariant>([['0_0', 'near']]);
    const away = SIZE / 2 + MEDIUM.near;
    const wish = (x: number) =>
      planPages([tiles.find(({ id }) => id === '0_0')!], shown, focusAt(x, 0), MEDIUM).load;
    expect(wish(away + 50)).toEqual([]);
    expect(wish(away + 200)).toMatchObject([{ variant: 'far' }]);
  });

  test('high above the town the light tiles do', () => {
    const { load } = planPages(tiles, NOTHING, focusAt(0, 0, { height: 600 }), MEDIUM);
    expect(load.every(({ variant }) => variant === 'far')).toBe(true);
  });

  test('the town ends at its first hole', () => {
    const shown = new Map(tiles.map(({ id }) => [id, 'far' as TileVariant]));
    expect(edgeDistance(tiles, shown, 0, 0, 2400)).toBe(2400);
    shown.delete('2_0');
    expect(edgeDistance(tiles, shown, 0, 0, 2400)).toBe(1.5 * SIZE);
  });

  test('little memory pulls the far reach in, never to nothing', () => {
    let far = 2400;
    for (let i = 0; i < 50; i++) far = fitFar(far, 2400, 200, 100);
    expect(far).toBe(700);
    for (let i = 0; i < 50; i++) far = fitFar(far, 2400, 50, 100);
    expect(far).toBe(2400);
    expect(fitFar(1500, 2400, 90, 100)).toBe(1500);
  });

  test('a package without rectangles', () => {
    expect(tileBounds({ id: 'a', glbUrl: '', centre: [100, 200] } as never)).toEqual([
      -360, -260, 560, 660,
    ]);
  });
});

describe('streamer', () => {
  let streamer: PageStreamer | null = null;
  afterEach(() => streamer?.stop());
  const rest = (ms = 0): Promise<void> => new Promise(done => setTimeout(done, ms));

  function town(answer: (id: string, variant: TileVariant) => boolean = () => true) {
    const shown = new Map<string, TileVariant>();
    const focus = focusAt(0, 0);
    const log = { asked: [] as string[], most: 0, now: 0, edges: [] as number[], complete: 0 };
    streamer = createPageStreamer({
      tiles,
      shown,
      focus: () => focus,
      reach: () => MEDIUM,
      async load(id, variant, isCurrent) {
        log.asked.push(`${id} ${variant}`);
        log.most = Math.max(log.most, ++log.now);
        await rest();
        log.now--;
        if (!answer(id, variant)) return false;
        if (!isCurrent()) return 'superseded';
        shown.set(id, variant);
        return true;
      },
      unload: id => void shown.delete(id),
      bytes: () => 0,
      limitBytes: 1,
      parallel: 3,
      onEdge: edge => void log.edges.push(edge),
      onComplete: () => void log.complete++,
    });
    return { shown, focus, log, streamer };
  }

  test('fills the town, a few tiles at a time, and says once when it is whole', async () => {
    const { shown, log, streamer } = town();
    streamer.start();
    await streamer.around(700, 2000);
    expect(shown.get('0_0')).toBe('near');
    expect(shown.has('1_1')).toBe(true);
    while (!log.complete) await rest(5);
    expect(log.most).toBeLessThanOrEqual(3);
    expect(streamer.stats()).toMatchObject({ near: 1, deferred: 0, loaded: shown.size });
    expect(log.edges[0]).toBe(0);
    expect(log.edges.at(-1)).toBe(MEDIUM.far);
    await rest(20);
    expect(log.complete).toBe(1);
  });

  test('after a jump the new place comes first and the old one goes', async () => {
    const { shown, focus, log, streamer } = town();
    streamer.start();
    while (!log.complete) await rest(5);
    log.asked.length = 0;
    focus.x = 4 * SIZE;
    streamer.update(performance.now());
    await rest();
    expect(log.asked[0]).toBe('4_0 near');
    while (streamer.stats().deferred) await rest(5);
    expect(shown.has('-2_0')).toBe(false);
    expect(shown.get('4_0')).toBe('near');
  });

  test('a broken tile rests and does not hold the start', async () => {
    const { log, streamer } = town(id => id !== '1_0');
    streamer.start();
    const from = performance.now();
    await streamer.around(700, 5000);
    expect(performance.now() - from).toBeLessThan(3000);
    while (!log.complete) await rest(5);
    expect(log.asked.filter(what => what.startsWith('1_0'))).toHaveLength(3);
    expect(log.edges.at(-1)).toBe(SIZE / 2);
  });
});
