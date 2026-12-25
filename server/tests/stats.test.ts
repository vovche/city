import { Database } from 'bun:sqlite';
import { expect, mock, test } from 'bun:test';
import type { Packet } from '../../app/src/stats/packet';
import { addPackets, emptySums } from '../src/tally';
import { BATCH, createStatsStore, type Sql } from '../src/stats-store';

// The Worker module names the Cloudflare runtime, which Bun does not have.
mock.module('cloudflare:workers', () => ({ DurableObject: class {} }));
const { default: worker } = await import('../src/index');
type Env = Parameters<typeof worker.fetch>[1];

const NOW = Date.UTC(2026, 11, 25, 10);
const DAY_MS = 24 * 3600_000;
const about = { v: 1, build: 'dev', map: 'M1', device: 'desk', quality: 'high' } as const;
const open: Packet = {
  ...{ ...about, kind: 'open', page: 'start', visit: 'new' },
  ...{ day: 0, from: 't.me', hour: 19 },
};
const tail: Packet = {
  ...about,
  kind: 'tail',
  tally: {
    modes: { car: 100, foot: 20 },
    deeds: { tow: 2 },
    cells: [[51_365, 'car', 100]],
    stuck: [[571, 358, 'push', 1]],
    fps: [50, 0.1],
    errors: { shader: 1 },
    firsts: ['moved'],
  },
  session: {
    ...{ seconds: 400, loadS: 10, end: 'normal' },
    ...{ last: 'tow', cell: 51_365, used: ['car', 'tow'] },
  },
};

function database(): Sql {
  const db = new Database(':memory:');
  return {
    all: (query, ...bindings) => db.query(query).all(...bindings) as Record<string, unknown>[],
    transaction: run => db.transaction(run)(),
  };
}

test('packets become the sums of a day', () => {
  const store = createStatsStore(database());
  for (const packet of [open, tail, tail]) expect(store.accept(packet, NOW)).toBeTrue();
  expect(store.merge(NOW)).toBeFalse();
  store.merge(NOW);
  const { periods, cells, stuck } = store.report('2026-12-25', '2026-12-25');
  expect(periods.length).toBe(1);
  expect(periods[0]!.counters).toMatchObject({
    ...{ packets: 3, opens: 1, 'visit:new': 1, 'mode:car': 200, played: 240 },
    ...{ 'deed:tow': 4, 'error:shader': 2, sessions: 2, 'sessions-long': 2 },
    ...{ 'day:0': 1, 'from:t.me': 1, 'hour:19': 1, 'first:moved': 2, 'last:tow': 2, 'used:car': 2 },
    ...{ 'fps:desk': 12_000, 'fps-weight:desk': 240, 'load-seconds': 20 },
  });
  expect(cells).toEqual({ 'car:51365': 200, 'exit:51365': 2 });
  expect(stuck).toEqual({ 'push:570:360': 2 });
});

test('the daily limit holds over merges and restarts, and ends with the day', () => {
  const sql = database();
  const store = createStatsStore(sql, 3);
  store.accept(open, NOW);
  store.accept(open, NOW);
  store.merge(NOW);
  const again = createStatsStore(sql, 3);
  expect(again.accept(open, NOW)).toBeTrue();
  expect(again.accept(open, NOW)).toBeFalse();
  expect(createStatsStore(sql, 3).accept(open, NOW)).toBeFalse();
  expect(again.accept(open, NOW + DAY_MS)).toBeTrue();
});

test('many packets are merged in portions', () => {
  const store = createStatsStore(database());
  for (let i = 0; i < BATCH + 5; i++) store.accept(open, NOW);
  expect(store.merge(NOW)).toBeTrue();
  expect(store.merge(NOW)).toBeFalse();
  expect(store.report('2026-12-25', '2026-12-25').periods[0]!.counters.opens).toBe(BATCH + 5);
});

test('days older than 90 become months', () => {
  const store = createStatsStore(database());
  for (const day of [0, 1]) {
    store.accept(tail, NOW + day * DAY_MS);
    store.merge(NOW + day * DAY_MS);
  }
  const later = NOW + 100 * DAY_MS;
  store.merge(later);
  store.merge(later);
  const { periods, cells } = store.report('2026-12', '2027-12-31');
  expect(periods.map(p => [p.name, p.counters.sessions])).toEqual([['2026-12', 2]]);
  expect(cells).toEqual({ 'car:51365': 200, 'exit:51365': 2 });
});

test('a flood of invented sites does not push out the real counters', () => {
  const sums = emptySums();
  const flood = Array.from({ length: 900 }, (_, i): Packet => ({ ...open, from: `s${i}.example` }));
  addPackets(sums, [...flood, tail]);
  const names = Object.keys(sums.counters);
  expect(names.filter(name => name.startsWith('from:')).length).toBe(41);
  expect(sums.counters['from:other']).toBe(860);
  expect(sums.counters.sessions).toBe(1);
});

const ORIGIN = 'https://city.lyshenko.com';
const KEY = 'a-long-secret-for-tests';
function env(taken = true, key: string | undefined = KEY): Env & { got: Packet[] } {
  const got: Packet[] = [];
  const stub = {
    accept: async (packet: Packet) => (got.push(packet), taken),
    report: async () => ({ periods: [], cells: {}, stuck: {} }),
  };
  const none = { create: async () => null, fetch: async () => new Response() };
  const STATS = { idFromName: (name: string) => name, get: () => stub };
  const ROOMS = { idFromName: (name: string) => name, get: () => none };
  return { got, ORIGINS: ORIGIN, STATS_KEY: key, STATS, ROOMS };
}
const post = (body: string, headers: Record<string, string> = { origin: ORIGIN }): Request =>
  new Request('https://x/api/stats', {
    method: 'POST',
    body,
    headers: { 'content-length': String(body.length), ...headers },
  });

test('the Worker takes good packets of the game only', async () => {
  const body = JSON.stringify(open);
  const e = env();
  const good = await worker.fetch(post(body), e);
  expect(good.status).toBe(204);
  expect(good.headers.get('access-control-allow-origin')).toBe(ORIGIN);
  const status = async (request: Request, on = e) => (await worker.fetch(request, on)).status;
  expect(await status(post(body, { origin: 'https://other.example' }))).toBe(403);
  expect(await status(post(body, {}))).toBe(403);
  expect(await status(post('{}'))).toBe(400);
  expect(await status(post(' '.repeat(5000)))).toBe(413);
  expect(e.got.length).toBe(1);
  expect(await status(new Request('https://x/other'))).toBe(404);
});

test('the report needs the key', async () => {
  const ask = async (key: string, on = env(), query = 'from=2026-12-01&to=2026-12-25') =>
    (
      await worker.fetch(
        new Request(`https://x/api/report?${query}`, {
          headers: { authorization: `Bearer ${key}` },
        }),
        on,
      )
    ).status;
  expect(await ask(KEY)).toBe(200);
  expect(await ask('wrong')).toBe(401);
  expect(await ask(KEY, env(), 'from=x&to=y')).toBe(400);
  expect(await ask('short', env(true, 'short'))).toBe(503);
});

test('a room is made for the game only; unknown names do not reach an object', async () => {
  const names: string[] = [];
  const e = env();
  e.ROOMS = {
    idFromName: name => name,
    get: () => ({
      create: async ({ name }) => (names.push(name), null),
      fetch: async () => new Response('in'),
    }),
  };
  const body = JSON.stringify({ mode: 'peace', time: 'day', weather: 'clear', map: 'M1' });
  const make = (text: string, origin = ORIGIN) =>
    worker.fetch(
      new Request('https://x/api/rooms', {
        ...{ method: 'POST', body: text },
        headers: { origin, 'content-length': String(text.length) },
      }),
      e,
    );
  expect((await make(body, 'https://other.example')).status).toBe(403);
  expect((await make('{}')).status).toBe(400);
  expect((await make(body)).status).toBe(503);
  expect(names.length).toBe(5);
  const enter = async (slug: string) =>
    (
      await worker.fetch(
        new Request(`https://x/ws/${slug}`, { headers: { origin: ORIGIN, upgrade: 'websocket' } }),
        e,
      )
    ).status;
  expect(await enter('zelenyi-bober')).toBe(200);
  expect(await enter('zelenyi-nobody')).toBe(404);
});

// Last: it closes the statistics of this module for the day.
test('«enough» stops asking the object, the limit is shared with the rooms', async () => {
  const body = JSON.stringify(open);
  expect((await worker.fetch(post(body), env(false))).status).toBe(429);
  const e = env();
  expect((await worker.fetch(post(body), e)).status).toBe(429);
  expect(e.got.length).toBe(0);
});
