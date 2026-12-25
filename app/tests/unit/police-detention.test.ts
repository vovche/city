import { describe, expect, test } from 'bun:test';
import {
  beginDetention,
  PHASES,
  resumeDetention,
  SENTENCE_S,
  sentenceLeft,
  stepDetention,
  type Detention,
} from '../../src/police/detention';
import { AWAY_M, OFFICER_CLEAR_M, pickRespawnSpot } from '../../src/police/respawn-spot';
import {
  alongWay,
  lengthOf,
  routeBetween,
  shownStretches,
  SHOWN_M,
  type RoadRow,
} from '../../src/police/route';
import {
  BARS_V,
  BENCH_AT,
  CELL_STAND,
  DOOR_U,
  INSIDE,
  LEAD_WAY,
  mayStand,
  MINE,
  STREET,
  toLocal,
  toWorld,
} from '../../src/site/police/plan';

/** Steps until the stage changes; returns the seconds it took. */
function stay(detention: Detention, finished: boolean): number {
  let seconds = 0;
  while (!stepDetention(detention, 0.1, finished)) seconds += 0.1;
  return seconds + 0.1;
}

describe('detention', () => {
  test('goes through every stage in order and ends', () => {
    const detention = beginDetention();
    const seen = [detention.phase];
    while (detention.phase !== 'done') {
      stay(detention, true);
      seen.push(detention.phase);
    }
    expect(seen).toEqual([...PHASES]);
    expect(stepDetention(detention, 100, true)).toBe(false);
  });

  test('the cell takes the whole sentence whatever the scene says', () => {
    const detention = resumeDetention(SENTENCE_S);
    expect(sentenceLeft(detention)).toBe(SENTENCE_S);
    expect(stay(detention, true)).toBeGreaterThanOrEqual(SENTENCE_S - 0.01);
    expect(detention.phase).toBe('open');
  });

  test('no time passes without steps, so a hidden page serves nothing', () => {
    const detention = resumeDetention(30);
    stepDetention(detention, 0, true);
    expect(sentenceLeft(detention)).toBe(30);
  });

  test('a stuck scene moves on by itself', () => {
    const detention = beginDetention();
    while (detention.phase !== 'cell') expect(stay(detention, false)).toBeLessThan(36);
  });

  test('a stored rest is kept within the sentence', () => {
    expect(sentenceLeft(resumeDetention(1e6))).toBe(SENTENCE_S);
    expect(sentenceLeft(resumeDetention(-5))).toBe(1);
  });
});

describe('road to the station', () => {
  const roads: RoadRow[] = [
    [
      'residential',
      [
        [0, 0],
        [100, 0],
      ],
    ],
    [
      'residential',
      [
        [100, 0],
        [100, 500],
      ],
    ],
    [
      'footway',
      [
        [0, 0],
        [100, 500],
      ],
    ],
  ];

  test('follows roads for cars, not paths', () => {
    const way = routeBetween(roads, { x: 1, z: 1 }, { x: 99, z: 499 })!;
    expect(way.length).toBe(3);
    expect(lengthOf(way)).toBe(600);
    expect(alongWay(way, 150)).toEqual({ x: 100, z: 50 });
    expect(alongWay(way, 1e4)).toEqual({ x: 100, z: 500 });
  });

  test('only the ends of a long way are shown', () => {
    expect(shownStretches(200)).toEqual([[0, 200]]);
    expect(shownStretches(1000)).toEqual([
      [0, SHOWN_M],
      [1000 - SHOWN_M, 1000],
    ]);
  });
});

describe('waking up elsewhere', () => {
  const xs = Array.from({ length: 301 }, (_, i) => i * 5);
  const ways = [{ xs, zs: xs.map(() => 0) }];
  const from = { x: 0, z: 0 };
  let n = 0;
  const random = (): number => (n = (n + 0.37) % 1);

  test('far enough away, where it is safe', () => {
    for (let i = 0; i < 40; i++) {
      const spot = pickRespawnSpot(ways, from, [], x => x > 500, random)!;
      expect(spot.x).toBeGreaterThan(500);
      expect(spot.x).toBeGreaterThanOrEqual(AWAY_M.least);
      expect(spot.x).toBeLessThanOrEqual(AWAY_M.most);
    }
  });

  test('not beside police, and null when nowhere will do', () => {
    const officers = [{ x: 600, z: 0 }];
    for (let i = 0; i < 40; i++) {
      const spot = pickRespawnSpot(ways, from, officers, () => true, random)!;
      expect(Math.abs(spot.x - 600)).toBeGreaterThanOrEqual(OFFICER_CLEAR_M);
    }
    expect(pickRespawnSpot(ways, from, [], () => false, random)).toBeNull();
  });
});

describe('station', () => {
  const shut = { staff: false, cell: false };
  const open = { staff: true, cell: true };

  test('the plan turns into the town and back', () => {
    const at = toWorld(7, 3);
    const back = toLocal(at.x, at.z);
    expect(back.u).toBeCloseTo(7, 2);
    expect(back.v).toBeCloseTo(3, 2);
  });

  test('a visitor gets as far as the lobby', () => {
    expect(mayStand(INSIDE.u, INSIDE.v, shut)).toBe(true);
    expect(mayStand(DOOR_U, STREET.v, shut)).toBe(true);
    expect(mayStand(14, 4, shut)).toBe(false);
    expect(mayStand(14, 4, open)).toBe(true);
    expect(mayStand(8, 0, shut)).toBe(false);
  });

  test('the bars hold until the door is open', () => {
    const u = MINE * 4 + 3.1;
    expect(mayStand(CELL_STAND.u, CELL_STAND.v, shut)).toBe(true);
    expect(mayStand(u, BARS_V, shut)).toBe(false);
    expect(mayStand(u, BARS_V, open)).toBe(true);
    expect(mayStand(u - 4, BARS_V, open)).toBe(false);
  });

  test('the way from the processing room to the cell is free', () => {
    let from = { u: 17.8, v: 3.7 };
    for (const to of LEAD_WAY) {
      for (let t = 0; t <= 1; t += 0.05) {
        const u = from.u + (to.u - from.u) * t;
        const v = from.v + (to.v - from.v) * t;
        expect([u, v, mayStand(u, v, open, 0.2)]).toEqual([u, v, true]);
      }
      from = to;
    }
    expect(mayStand(BENCH_AT.u, BENCH_AT.v, open)).toBe(false);
  });
});
