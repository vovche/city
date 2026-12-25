import { expect, test } from 'bun:test';
import { createOutbox, type StatsStorage } from '../../src/stats/outbox';
import type { Packet } from '../../src/stats/packet';
import { createSend, nextDay } from '../../src/stats/send';
import {
  cameFrom,
  countsAsPlay,
  createStats,
  reportOpen,
  type StatsSample,
} from '../../src/stats/stats';

class Memory implements StatsStorage {
  readonly map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  key = (i: number): string | null => [...this.map.keys()][i] ?? null;
  getItem = (key: string): string | null => this.map.get(key) ?? null;
  setItem = (key: string, value: string): void => void this.map.set(key, value);
  removeItem = (key: string): void => void this.map.delete(key);
}

const START = Date.UTC(2026, 11, 25, 10);
const walking: StatsSample = {
  ...{ mode: 'foot', x: 570, y: 0, z: 360 },
  ...{ ground: 0, active: true, pushing: false },
};

function world(storage: StatsStorage | null = new Memory()) {
  const sent: Packet[] = [];
  let now = START;
  const page = (tab: string, on = true) => {
    const stats = createStats({
      ...{ url: 'https://stats.example/api/stats', storage, tab, on },
      about: () => ({ build: 'dev', map: 'M1', device: 'desk', quality: 'high' }),
      send: async packet => void sent.push(packet),
      now: () => now,
      random: () => 0.5,
    });
    const play = (s: number, sample = walking): void => {
      for (let i = 0; i < s * 10; i++) {
        now += 100;
        stats.update(0.1, sample);
      }
    };
    return { ...stats, play };
  };
  return { sent, page, wait: (ms: number) => void (now += ms), now: () => now };
}
const settle = () => new Promise(done => setTimeout(done));
const played = (packets: Packet[]): number =>
  packets.reduce((s, p) => s + (p.kind === 'open' ? 0 : (p.tally.modes.foot ?? 0)), 0);

test('five minutes of play are one packet, idling is none', () => {
  const { sent, page } = world();
  const game = page('a');
  game.ready(12);
  game.play(310);
  expect(sent.map(p => p.kind)).toEqual(['part']);
  const idle = { ...walking, active: false };
  // The last ten seconds of play belong to the second window.
  game.play(300, idle);
  expect(sent.length).toBe(2);
  game.play(700, idle);
  expect(sent.length).toBe(2);
});

test('the next start sends the rest, nothing twice', async () => {
  const { sent, page } = world();
  const first = page('a');
  first.ready(12);
  first.play(400);
  first.leave(true);
  const second = page('a');
  second.ready(9);
  await settle();
  expect(sent.map(p => p.kind)).toEqual(['part', 'tail']);
  expect(played(sent)).toBeCloseTo(400, -1);
  const tail = sent[1]!;
  expect(tail.kind === 'tail' && tail.session).toMatchObject({
    ...{ seconds: 400, loadS: 12, end: 'normal' },
    ...{ last: 'calm', used: ['foot'] },
  });
  page('a').ready(9);
  await settle();
  expect(sent.length).toBe(3);
  expect(played(sent)).toBeCloseTo(400, -1);
});

test('a crash loses half a minute at most and is called a crash', async () => {
  const { sent, page } = world();
  const first = page('a');
  first.ready(5);
  first.play(100);
  page('a').ready(5);
  await settle();
  const tail = sent[0]!;
  expect(tail.kind === 'tail' && tail.session.end).toBe('crash');
  expect(played(sent)).toBeGreaterThanOrEqual(70);
});

test('another tab leaves a living one alone and takes a silent one once', async () => {
  const { sent, page, wait } = world();
  const first = page('a');
  first.ready(5);
  first.play(60);
  page('b').ready(5);
  await settle();
  expect(sent).toEqual([]);
  first.leave(false);
  wait(100_000);
  page('c').ready(5);
  await settle();
  const before = played(sent);
  expect(before).toBeCloseTo(60, -1);
  // The sleeping tab wakes up: its window has been sent already.
  first.back();
  first.play(310);
  expect(played(sent)).toBeCloseTo(before + 300, -1);
});

test('leaving during the loading is told as never loaded', async () => {
  const { sent, page } = world();
  page('a').leave(true);
  page('a').ready(5);
  await settle();
  const tail = sent[0]!;
  expect(tail.kind === 'tail' && tail.session.loadS).toBeNull();
});

test('switched off: nothing is sent and nothing stays', async () => {
  const memory = new Memory();
  const { sent, page } = world(memory);
  const game = page('a');
  game.ready(5);
  game.play(60);
  game.setOn(false);
  game.play(700);
  game.leave(true);
  expect(memory.length).toBe(0);
  page('b', false).ready(5);
  await settle();
  expect(sent).toEqual([]);
});

test('works without storage', () => {
  const { sent, page } = world(null);
  const game = page('a');
  game.ready(5);
  game.play(310);
  game.leave(true);
  expect(sent.length).toBe(1);
});

test('visits: new, back, and new again after 90 days', () => {
  const memory = new Memory();
  const { sent, wait, now } = world(memory);
  const open = () =>
    reportOpen('start', {
      ...{ url: 'x', storage: memory, tab: 'a', on: true, now, referrer: '', host: 'x' },
      about: () => ({ build: 'dev', map: '', device: 'desk', quality: '' }),
      send: async packet => void sent.push(packet),
    });
  const DAY_MS = 24 * 3600_000;
  open();
  open();
  wait(7 * DAY_MS);
  open();
  wait(91 * DAY_MS);
  open();
  expect(sent.map(p => p.kind === 'open' && [p.visit, p.day])).toEqual([
    ['new', 0],
    ['back', null],
    ['back', 7],
    ['new', 0],
  ]);
});

const packet: Packet = {
  ...{ v: 1, build: 'dev', map: '', device: 'desk', quality: '' },
  ...{ kind: 'open', page: 'start', visit: 'new', day: 0, from: null, hour: 1 },
};

test('a failed packet goes once more with the next one', async () => {
  const outbox = createOutbox(new Memory(), 'a');
  const bodies: string[] = [];
  let fail = true;
  const request = (async (_url: string, init: RequestInit) => {
    if (fail) throw new Error('offline');
    bodies.push(String(init.body));
    return new Response(null, { status: 204 });
  }) as unknown as typeof fetch;
  const send = createSend('https://x', outbox, request, () => START);
  await send(packet);
  fail = false;
  await send(packet);
  await send(packet);
  expect(bodies.length).toBe(3);
});

test('«enough» keeps the game silent until midnight UTC', async () => {
  let now = START;
  let calls = 0;
  const request = (async () => {
    calls++;
    return new Response(null, { status: 429 });
  }) as unknown as typeof fetch;
  const send = createSend('https://x', createOutbox(new Memory(), 'a'), request, () => now);
  await send(packet);
  await send(packet);
  expect(calls).toBe(1);
  now = nextDay(START);
  await send(packet);
  expect(calls).toBe(2);
});

test('developers and robots are not counted', () => {
  const site = { hostname: 'city.lyshenko.com', search: '' };
  expect(countsAsPlay(site, false)).toBeTrue();
  expect(countsAsPlay(site, true)).toBeFalse();
  expect(countsAsPlay({ ...site, search: '?frozen=1' }, false)).toBeFalse();
  expect(countsAsPlay({ ...site, hostname: 'localhost' }, false)).toBeFalse();
});

test('first steps are told once in the life of a browser', async () => {
  const { sent, page } = world();
  const visit = () => {
    const game = page('a');
    game.ready(5);
    let x = 0;
    const drive = (mode: string, frames: number, step: number) => {
      for (let i = 0; i < frames; i++) game.play(0.1, { ...walking, mode, x: (x += step) });
    };
    drive('car', 700, 2);
    drive('foot', 100, 0.1);
    game.deed('arrest');
    game.leave(true);
  };
  visit();
  visit();
  page('a').ready(5);
  await settle();
  const [first, second] = sent as Extract<Packet, { kind: 'tail' }>[];
  expect(first!.tally.firsts).toEqual(['loaded', 'moved', 'drove', 'drove-km', 'left-car']);
  expect(first!.session).toMatchObject({ last: 'arrest', used: ['car', 'foot', 'arrest'] });
  expect(first!.session.cell).not.toBeNull();
  expect(second!.tally.firsts).toEqual([]);
});

test('only the name of the site that led here is kept', () => {
  const own = 'city.lyshenko.com';
  expect(cameFrom('', own)).toBe('direct');
  expect(cameFrom('https://www.Facebook.com/groups/1?id=2', own)).toBe('facebook.com');
  expect(cameFrom(`https://${own}/`, own)).toBeNull();
  expect(cameFrom('rubbish', own)).toBeNull();
});
