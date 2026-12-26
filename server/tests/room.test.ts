import { expect, test } from 'bun:test';
import { encodeMotion } from '../../app/src/net/motion';
import {
  COUNTDOWN_MS,
  readToRoom,
  type FromRoom,
  type GameEvent,
} from '../../app/src/net/protocol';
import {
  createRoom,
  KEEP_EMPTY_MS,
  KEEP_PLACE_MS,
  newRoom,
  WRONG_CODES,
  type Connection,
  type Link,
  type Saved,
} from '../src/room';

const KEY = 'key-key-key-key-key';
const CAR = { kind: 'sedan', paint: 1, model: 'lanos' };
const SPOT = { x: 1, y: 2, z: 3, yaw: 0 };

interface Client extends Connection {
  got: FromRoom[];
  frames: Uint8Array[];
  shut: number | null;
}

function setup() {
  let now = 1_000_000;
  let secrets = 0;
  let disk: string | null = null;
  let writes = 0;
  const clients = new Set<Client>();
  const save = (saved: Saved | null): void => {
    writes++;
    disk = saved && JSON.stringify(saved);
  };
  const start = (saved: Saved) =>
    createRoom(saved, {
      ...{ now: () => now, save, connections: () => clients, code: () => '7777' },
      secret: () => `secret-secret-secret-${secrets++}`,
    });
  const info = {
    ...({ mode: 'peace', time: 'day', weather: 'clear', map: 'M1' } as const),
    ...{
      name: 'Зелений бобер',
      slug: 'zelenyi-bober',
      code: '5435',
      key: KEY,
      seed: 1,
      since: now,
    },
  };
  let room = start(newRoom(info));
  save(newRoom(info));

  const connect = (address = 'a'): Client => {
    const link: Link = { player: null, resume: '', since: now, seen: null };
    const client: Client = {
      ...{ link, address, got: [], frames: [], shut: null, keep: () => undefined },
      send(data) {
        if (typeof data === 'string') client.got.push(JSON.parse(data) as FromRoom);
        else client.frames.push(data);
      },
      close(code) {
        client.shut = code;
        clients.delete(client);
        room.closed(client);
      },
    };
    clients.add(client);
    room.open(client);
    return client;
  };
  const say = (client: Client, message: object): void => room.text(client, JSON.stringify(message));
  const hello = (client: Client, extra: object = { key: KEY }): Client => {
    say(client, { t: 'hello', v: 1, nick: 'Їжак', look: { body: 'youth' }, map: 'M1', ...extra });
    return client;
  };
  let ids = 0;
  const act = (client: Client, e: GameEvent): FromRoom => {
    say(client, { t: 'event', id: ++ids, e });
    return client.got.findLast(m => (m.t === 'accepted' || m.t === 'denied') && m.id === ids)!;
  };
  return {
    ...{ connect, say, hello, act, clients },
    enter: () => hello(connect()),
    drop(client: Client) {
      clients.delete(client);
      room.closed(client);
    },
    wait(ms: number) {
      now += ms;
      const at = room.nextWake();
      if (at !== null && at <= now) room.wake();
    },
    /** The object was thrown out of memory: the connections and the disk stay. */
    sleep() {
      for (const client of clients) client.link = JSON.parse(JSON.stringify(client.link)) as Link;
      room = start(JSON.parse(disk!) as Saved);
    },
    room: () => room,
    now: () => now,
    disk: () => disk,
    writes: () => writes,
  };
}
const last = <T extends FromRoom['t']>(client: Client, t: T) =>
  client.got.findLast(m => m.t === t) as Extract<FromRoom, { t: T }>;

test('friends enter by link and by code and see each other', () => {
  const { connect, hello, enter } = setup();
  const a = enter();
  expect(last(a, 'welcome')).toMatchObject({ you: 0, room: { name: 'Зелений бобер' } });
  const b = hello(connect(), { code: '5435' });
  expect(last(b, 'welcome').you).toBe(1);
  expect(last(b, 'welcome').players.map(p => p.id)).toEqual([0, 1]);
  expect(last(a, 'player').player.id).toBe(1);
});

test('refusals: version, map, code, full', () => {
  const { connect, hello, enter, say } = setup();
  const why = (extra: object): string =>
    last(hello(connect(`x${Math.random()}`), extra), 'refused').why;
  expect(why({ v: 2, key: KEY })).toBe('version');
  expect(why({ map: 'M2', key: KEY })).toBe('map');
  expect(why({ code: '0000' })).toBe('code');
  expect(why({})).toBe('code');
  const mute = connect();
  say(mute, { t: 'time', c: 1 });
  expect(last(mute, 'refused').why).toBe('hello');
  for (let i = 0; i < 8; i++) enter();
  expect(why({ key: KEY })).toBe('full');
});

test('guessing the code is slow and ends with a new code; the link still works', () => {
  const { connect, hello, enter } = setup();
  const a = enter();
  const guess = (address: string): string =>
    last(hello(connect(address), { code: '0000' }), 'refused').why;
  expect(Array.from({ length: 6 }, () => guess('one'))).toEqual([
    ...Array.from({ length: 5 }, () => 'code'),
    'wait',
  ]);
  for (let i = 5; i < WRONG_CODES; i++) guess(`address ${i}`);
  expect(last(a, 'code').code).toBe('7777');
  expect(last(hello(connect('b'), { code: '5435' }), 'refused').why).toBe('code');
  expect(last(hello(connect('one')), 'welcome').you).toBe(1);
});

test('a lost connection keeps its place for a minute', () => {
  const { connect, hello, enter, drop, wait } = setup();
  const a = enter();
  const b = enter();
  const { resume } = last(b, 'welcome');
  drop(b);
  expect(last(a, 'player').player).toMatchObject({ id: 1, lost: true });
  expect(last(enter(), 'welcome').you).toBe(2);
  wait(20_000);
  const again = hello(connect(), { resume });
  expect(last(again, 'welcome').you).toBe(1);
  expect(last(a, 'player').player.lost).toBeFalse();
  drop(again);
  wait(KEEP_PLACE_MS + 1);
  expect(last(a, 'left').id).toBe(1);
  expect(last(hello(connect(), { resume }), 'refused').why).toBe('code');
});

test('a phone that comes back before the old connection is dead replaces it', () => {
  const { connect, hello, enter } = setup();
  const a = enter();
  const b = enter();
  const again = hello(connect(), { resume: last(b, 'welcome').resume });
  expect(last(again, 'welcome')).toMatchObject({ you: 1 });
  expect(last(again, 'welcome').players.length).toBe(2);
  expect(b.shut).toBe(4002);
  expect(a.got.some(m => m.t === 'left')).toBeFalse();
});

test('events reach everybody, chat has a limit', () => {
  const { enter, act } = setup();
  const [a, b] = [enter(), enter()];
  expect(act(a, { k: 'chat', text: ' привіт ' }).t).toBe('accepted');
  expect(last(b, 'event')).toMatchObject({ by: 0, e: { k: 'chat', text: 'привіт' } });
  const answers = Array.from({ length: 5 }, () => act(a, { k: 'chat', text: 'x' }).t);
  expect(answers).toEqual(['accepted', 'accepted', 'accepted', 'accepted', 'denied']);
  expect(act(b, { k: 'phrase', n: 1 }).t).toBe('accepted');
});

test('one car has one driver, one seat one passenger', () => {
  const { enter, act } = setup();
  const [a, b, c] = [enter(), enter(), enter()];
  expect(act(a, { k: 'drive', car: CAR, key: 'p:1' }).t).toBe('accepted');
  expect(act(b, { k: 'drive', car: CAR, key: 'p:1' })).toMatchObject({ why: 'busy' });
  expect(act(b, { k: 'sit', driver: 0, place: 1 }).t).toBe('accepted');
  expect(act(c, { k: 'sit', driver: 0, place: 1 })).toMatchObject({ why: 'busy' });
  expect(act(c, { k: 'sit', driver: 1, place: 1 })).toMatchObject({ why: 'wrong' });
  expect(act(a, { k: 'park', spot: SPOT }).t).toBe('accepted');
  expect(b.link.player!.seat).toBeNull();
  expect(last(enter(), 'welcome').cars).toEqual([{ key: 'p:1', car: CAR, spot: SPOT, by: null }]);
  expect(act(b, { k: 'drive', car: CAR, key: 'p:1' }).t).toBe('accepted');
});

test('a driver who leaves takes the car and the seats along', () => {
  const { enter, act, say } = setup();
  const [a, b] = [enter(), enter()];
  act(a, { k: 'drive', car: CAR, key: null });
  act(b, { k: 'sit', driver: 0, place: 2 });
  say(a, { t: 'bye' });
  expect(a.shut).toBe(1000);
  expect(b.link.player!.seat).toBeNull();
  expect(last(b, 'left').id).toBe(0);
  expect(last(enter(), 'welcome').cars).toEqual([]);
});

test('motion goes only where it is asked to, with the place of the sender', () => {
  const { enter, room } = setup();
  const [a, b, c] = [enter(), enter(), enter()];
  const frame = new Uint8Array(33);
  frame.set(
    encodeMotion({
      ...{ mode: 'foot', flags: 0, seq: 1, time: 1, x: 5, y: 0, z: 0, yaw: 0 },
      ...{ vx: 0, vy: 0, vz: 0, extra: [0, 0, 0, 0] },
    }),
    1,
  );
  frame[0] = 1 << 2;
  room().motion(b, frame);
  expect([a.frames.length, b.frames.length, c.frames.length]).toEqual([0, 0, 1]);
  expect(c.frames[0]![0]).toBe(1);
  expect(c.frames[0]!.subarray(1)).toEqual(frame.subarray(1));
  room().motion(b, new Uint8Array(500));
  for (let i = 0; i < 100; i++) room().motion(b, frame);
  expect(c.frames.length).toBe(30);
});

test('a sleep changes nothing', () => {
  const { enter, act, sleep, connect, hello, drop } = setup();
  const [a, b, c] = [enter(), enter(), enter()];
  act(a, { k: 'drive', car: CAR, key: 'p:1' });
  act(b, { k: 'sit', driver: 0, place: 1 });
  const { resume } = last(c, 'welcome');
  drop(c);
  sleep();
  expect(act(b, { k: 'drive', car: CAR, key: 'p:1' })).toMatchObject({ why: 'wrong' });
  expect(last(hello(connect(), { resume }), 'welcome').you).toBe(2);
  expect(act(a, { k: 'park', spot: SPOT }).t).toBe('accepted');
  expect(b.link.player!.seat).toBeNull();
});

test('strangers are shown out and an empty room is forgotten', () => {
  const { connect, enter, say, wait, disk, hello } = setup();
  const quiet = connect();
  wait(11_000);
  expect(quiet.shut).toBe(4001);
  const a = enter();
  wait(KEEP_EMPTY_MS * 2);
  expect(disk()).not.toBeNull();
  say(a, { t: 'bye' });
  wait(KEEP_EMPTY_MS - 1);
  expect(disk()).not.toBeNull();
  wait(2);
  expect(disk()).toBeNull();
  expect(last(hello(connect()), 'refused').why).toBe('gone');
});

test('talk, motion and witnessing write nothing', () => {
  const { enter, act, say, writes } = setup();
  const [a, b] = [enter(), enter()];
  const before = writes();
  act(a, { k: 'chat', text: 'x' });
  act(b, { k: 'emote', name: 'wave' });
  say(a, { t: 'seen', x: 1, z: 2, mode: 'foot' });
  say(a, { t: 'time', c: 5 });
  say(a, { t: 'signal', to: 1, data: 'offer' });
  expect(last(b, 'signal')).toEqual({ t: 'signal', from: 0, data: 'offer' });
  expect(last(a, 'time').c).toBe(5);
  expect(writes()).toBe(before);
});

test('a flood closes the connection', () => {
  const { enter, say } = setup();
  const a = enter();
  for (let i = 0; i < 401 && a.shut === null; i++) say(a, { t: 'time', c: i });
  expect(a.shut).toBe(4003);
});

test('wreck deletes driven car, clears player.car and seats, and rejects when on foot', () => {
  const { enter, act, sleep } = setup();
  const [a, b] = [enter(), enter()];
  expect(act(a, { k: 'wreck' })).toMatchObject({ why: 'wrong' });
  expect(act(a, { k: 'drive', car: CAR, key: 'p:9' }).t).toBe('accepted');
  expect(act(b, { k: 'sit', driver: 0, place: 1 }).t).toBe('accepted');
  expect(act(a, { k: 'wreck' }).t).toBe('accepted');
  expect(last(b, 'event')).toMatchObject({ by: 0, e: { k: 'wreck' }, key: 'p:9' });
  expect(a.link.player!.car).toBeNull();
  expect(b.link.player!.seat).toBeNull();
  expect(act(a, { k: 'wreck' })).toMatchObject({ why: 'wrong' });
  sleep();
  expect(last(enter(), 'welcome').cars).toEqual([]);
});

test('native race lifecycle persists state, serves late joiners, and prunes leavers', () => {
  const { enter, act, say, wait, now, sleep, writes } = setup();
  const [a, b, c] = [enter(), enter(), enter()];
  expect(act(a, { k: 'raceCancel' })).toMatchObject({ why: 'wrong' });
  expect(act(a, { k: 'raceCp', cp: 0 })).toMatchObject({ why: 'wrong' });

  const startAt = now();
  expect(act(a, { k: 'raceStart', track: 2, checkpoints: 3 }).t).toBe('accepted');
  const late = enter();
  const welcomeRace = last(late, 'welcome').race;
  expect(welcomeRace).toEqual({
    track: 2,
    startedBy: 0,
    goAt: startAt + COUNTDOWN_MS,
    checkpoints: 3,
    players: [0, 1, 2].map(id => ({
      id,
      nextCp: 0,
      lastCpAt: startAt,
      finishMs: null,
      dnf: false,
      left: false,
    })),
  });

  // Before goAt checkpoints and finish are rejected.
  expect(act(a, { k: 'raceCp', cp: 0 })).toMatchObject({ why: 'wrong' });
  expect(act(a, { k: 'raceFinish' })).toMatchObject({ why: 'wrong' });

  wait(COUNTDOWN_MS + 100);
  const writesBeforeCp = writes();
  expect(act(a, { k: 'raceCp', cp: 1 })).toMatchObject({ why: 'wrong' });
  expect(act(a, { k: 'raceCp', cp: 0 }).t).toBe('accepted');
  expect(act(a, { k: 'raceCp', cp: 0 })).toMatchObject({ why: 'wrong' });
  expect(act(a, { k: 'raceCp', cp: 1 }).t).toBe('accepted');
  // Final index belongs to raceFinish, not raceCp.
  expect(act(a, { k: 'raceCp', cp: 2 })).toMatchObject({ why: 'wrong' });
  // Intermediate checkpoints stay in memory only.
  expect(writes()).toBe(writesBeforeCp);

  // Late joiner is not in players list so cannot score checkpoints.
  expect(act(late, { k: 'raceCp', cp: 0 })).toMatchObject({ why: 'wrong' });

  wait(1_400);
  expect(act(a, { k: 'raceFinish' }).t).toBe('accepted');
  expect(act(a, { k: 'raceFinish' })).toMatchObject({ why: 'wrong' });
  expect(act(a, { k: 'raceDnf' })).toMatchObject({ why: 'wrong' });

  expect(act(b, { k: 'raceDnf' }).t).toBe('accepted');
  expect(act(b, { k: 'raceCp', cp: 0 })).toMatchObject({ why: 'wrong' });

  // Finisher stays marked left: true; unfinished leaver is removed.
  say(a, { t: 'bye' });
  say(c, { t: 'bye' });
  sleep();
  const after = last(enter(), 'welcome').race!;
  expect(
    after.players.map(p => ({ id: p.id, finishMs: p.finishMs, dnf: p.dnf, left: p.left })),
  ).toEqual([
    { id: 0, finishMs: 1_500, dnf: false, left: true },
    { id: 1, finishMs: null, dnf: true, left: false },
  ]);

  expect(act(b, { k: 'raceCancel' }).t).toBe('accepted');
  expect(last(enter(), 'welcome').race).toBeNull();
  expect(act(b, { k: 'raceCancel' })).toMatchObject({ why: 'wrong' });
});

test('seen anti-cheat checks distance only when witness reports are fresh', () => {
  const { enter, act, say, wait } = setup();
  const [a, b] = [enter(), enter()];

  // Without any seen report, park and sit are allowed.
  expect(act(a, { k: 'drive', car: CAR, key: 'p:1' }).t).toBe('accepted');
  expect(act(b, { k: 'sit', driver: 0, place: 1 }).t).toBe('accepted');
  expect(act(b, { k: 'stand' }).t).toBe('accepted');

  // Fresh seen reports far apart reject sit (> 200 m).
  say(a, { t: 'seen', x: 0, z: 0, mode: 'car' });
  say(b, { t: 'seen', x: 250, z: 0, mode: 'foot' });
  expect(act(b, { k: 'sit', driver: 0, place: 1 })).toMatchObject({ why: 'wrong' });

  // Fresh seen rejects teleport park (> 300 m), allows within 300 m.
  expect(act(a, { k: 'park', spot: { x: 350, y: 0, z: 0, yaw: 0 } })).toMatchObject({
    why: 'wrong',
  });
  expect(act(a, { k: 'park', spot: { x: 200, y: 0, z: 0, yaw: 0 } }).t).toBe('accepted');

  // Fresh seen rejects claiming a parked car > 200 m away.
  say(b, { t: 'seen', x: 500, z: 0, mode: 'foot' });
  expect(act(b, { k: 'drive', car: CAR, key: 'p:1' })).toMatchObject({ why: 'wrong' });

  // After seen goes stale (> 15 s), distance checks are skipped.
  wait(16_000);
  expect(act(b, { k: 'drive', car: CAR, key: 'p:1' }).t).toBe('accepted');
  expect(act(b, { k: 'park', spot: { x: 1000, y: 0, z: 0, yaw: 0 } }).t).toBe('accepted');

  // Re-establish fresh seen for both far apart, then let only one go stale -> sit allowed.
  say(a, { t: 'seen', x: 0, z: 0, mode: 'car' });
  expect(act(a, { k: 'drive', car: CAR, key: null }).t).toBe('accepted');
  expect(act(b, { k: 'sit', driver: 0, place: 1 }).t).toBe('accepted');
});

test('readToRoom validates new wreck and race events', () => {
  const ev = (e: unknown) => readToRoom(JSON.stringify({ t: 'event', id: 1, e }));
  expect(ev({ k: 'wreck' })).toEqual({ t: 'event', id: 1, e: { k: 'wreck' } });
  expect(ev({ k: 'raceStart', track: 0, checkpoints: 2 })).not.toBeNull();
  expect(ev({ k: 'raceStart', track: 19, checkpoints: 50 })).not.toBeNull();
  expect(ev({ k: 'raceStart', track: 20, checkpoints: 3 })).toBeNull();
  expect(ev({ k: 'raceStart', track: 0, checkpoints: 1 })).toBeNull();
  expect(ev({ k: 'raceStart', track: 0, checkpoints: 51 })).toBeNull();
  expect(ev({ k: 'raceCancel' })).toEqual({ t: 'event', id: 1, e: { k: 'raceCancel' } });
  expect(ev({ k: 'raceCp', cp: 0 })).not.toBeNull();
  expect(ev({ k: 'raceCp', cp: 49 })).not.toBeNull();
  expect(ev({ k: 'raceCp', cp: 50 })).toBeNull();
  expect(ev({ k: 'raceFinish' })).toEqual({ t: 'event', id: 1, e: { k: 'raceFinish' } });
  expect(ev({ k: 'raceDnf' })).toEqual({ t: 'event', id: 1, e: { k: 'raceDnf' } });
});
