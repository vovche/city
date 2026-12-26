import { describe, expect, test } from 'bun:test';
import {
  compactCar,
  CYBER_MODEL,
  CYBER_WIRE,
  decodeCarModel,
  encodeCarModel,
  freeSeat,
  parkedKey,
  seatLocalOffset,
  seatWorldPose,
  wireDriveKey,
} from '../../src/friends/car-key';
import type { Car, FromRoom, MovedCar, Player, RoomInfo, RoomRace } from '../../src/net/protocol';
import { RoomLink } from '../../src/net/room-link';

const carA: Car = { kind: 'sedan', paint: 1, model: 'lanos' };
const carB: Car = { kind: 'suv', paint: 2, model: 'duster' };
const roomInfo: RoomInfo = {
  ...{ name: 'Зелений бобер', slug: 'zelenyi-bober', code: '1234', key: 'key-1234567890123456' },
  ...{ mode: 'peace', time: 'day', weather: 'clear', map: 'M61', seed: 42, since: 1000 },
};
const player = (id: number, over: Partial<Player> = {}): Player => ({
  ...{ id, nick: `Гравець${id}`, look: {}, away: false, lost: false, car: null, seat: null },
  ...over,
});

class FakeSocket {
  static OPEN = 1;
  static CLOSED = 3;
  static last: FakeSocket | null = null;
  readyState = FakeSocket.OPEN;
  binaryType = 'arraybuffer';
  bufferedAmount = 0;
  sent: unknown[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: string | ArrayBuffer }) => void) | null = null;
  onclose: ((ev: { code: number }) => void) | null = null;
  constructor(_url: string) {
    FakeSocket.last = this;
    queueMicrotask(() => this.onopen?.());
  }
  send(data: unknown) {
    this.sent.push(data);
  }
  close(code = 1000) {
    this.readyState = FakeSocket.CLOSED;
    this.onclose?.({ code });
  }
  receive(msg: FromRoom) {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
}

class MemoryStorage {
  private map = new Map<string, string>();
  getItem = (k: string) => this.map.get(k) ?? null;
  setItem = (k: string, v: string) => void this.map.set(k, v);
  removeItem = (k: string) => void this.map.delete(k);
}

async function withFakeRoom(
  run: (link: RoomLink, socket: FakeSocket) => void | Promise<void>,
  opts: {
    cars?: MovedCar[];
    race?: RoomRace | null;
    beforeConnect?: (link: RoomLink) => void;
  } = {},
) {
  const prevWs = globalThis.WebSocket;
  const prevStorage = globalThis.sessionStorage;
  globalThis.WebSocket = FakeSocket as unknown as typeof WebSocket;
  globalThis.sessionStorage = new MemoryStorage() as unknown as Storage;
  const link = new RoomLink({ slug: roomInfo.slug, nick: 'Водій', key: roomInfo.key });
  opts.beforeConnect?.(link);
  try {
    const connecting = link.connect();
    const socket = FakeSocket.last!;
    socket.receive({
      t: 'welcome',
      you: 0,
      resume: 'resume-1234567890123456',
      room: roomInfo,
      now: 5000,
      players: [player(0), player(1)],
      cars: opts.cars ?? [],
      relayHz: 10,
      ...(opts.race !== undefined ? { race: opts.race } : {}),
    });
    await connecting;
    await run(link, socket);
  } finally {
    link.close(false);
    globalThis.WebSocket = prevWs;
    globalThis.sessionStorage = prevStorage;
  }
}

describe('car-key helpers', () => {
  test('encodes and decodes cybertruck model id', () => {
    expect(encodeCarModel(CYBER_MODEL)).toBe(CYBER_WIRE);
    expect(encodeCarModel('lanos')).toBe('lanos');
    expect(encodeCarModel(undefined)).toBe('');
    expect(decodeCarModel(CYBER_WIRE)).toBe(CYBER_MODEL);
    expect(decodeCarModel('lanos')).toBe('lanos');
  });

  test('formats parked keys rounded to whole metres', () => {
    expect(parkedKey(12.4, -7.6)).toBe('parked:12,-8');
    expect(parkedKey(-0.2, 0.2)).toBe('parked:-0,0');
  });

  test('picks wireDriveKey according to car source', () => {
    expect(wireDriveKey('parked', 'parked:10,20')).toBe('parked:10,20');
    expect(wireDriveKey('parked', 'start')).toBeNull();
    expect(wireDriveKey('runtime', 'local', 'room:5')).toBe('room:5');
    expect(wireDriveKey('runtime', 'parked:1,2')).toBe('parked:1,2');
    expect(wireDriveKey('runtime', 'room:9')).toBe('room:9');
    expect(wireDriveKey('runtime', 'traffic:3')).toBeNull();
    expect(wireDriveKey('free', 'start')).toBeNull();
    expect(wireDriveKey('traffic', 'traffic:7', 'room:1')).toBeNull();
  });

  test('computes seatLocalOffset and rotated seatWorldPose', () => {
    const dims = { length: 4, width: 2 };
    expect(seatLocalOffset(1, 4, 2)).toEqual({ x: 0.48, y: 0.48, z: -0.16 });
    expect(seatLocalOffset(2, 4, 2)).toEqual({ x: -0.48, y: 0.48, z: 0.72 });
    expect(seatLocalOffset(3, 4, 2)).toEqual({ x: 0.48, y: 0.48, z: 0.72 });

    const straight = seatWorldPose({ x: 10, y: 2, z: 20, yaw: 0 }, 1, dims);
    expect(straight.x).toBeCloseTo(10.48);
    expect(straight.y).toBeCloseTo(2.48);
    expect(straight.z).toBeCloseTo(19.84);
    expect(straight.yaw).toBe(0);

    // Rotated by +90 deg: local +x -> world -z, local -z -> world -x.
    const turned = seatWorldPose({ x: 10, y: 2, z: 20, yaw: Math.PI / 2 }, 1, dims);
    expect(turned.x).toBeCloseTo(10 - 0.16);
    expect(turned.y).toBeCloseTo(2.48);
    expect(turned.z).toBeCloseTo(20 - 0.48);
    expect(turned.yaw).toBeCloseTo(Math.PI / 2);
  });

  test('picks first free passenger seat and respects maxSeats', () => {
    expect(freeSeat([], 0)).toBe(1);
    expect(freeSeat([{ seat: { driver: 0, place: 1 } }], 0)).toBe(2);
    expect(
      freeSeat([{ seat: { driver: 0, place: 1 } }, { seat: { driver: 0, place: 3 } }], 0),
    ).toBe(2);
    expect(
      freeSeat(
        [
          { seat: { driver: 0, place: 1 } },
          { seat: { driver: 0, place: 2 } },
          { seat: { driver: 0, place: 3 } },
        ],
        0,
      ),
    ).toBeNull();
    expect(freeSeat([{ seat: { driver: 0, place: 1 } }], 0, 1)).toBeNull();
    expect(freeSeat([{ seat: { driver: 1, place: 1 } }], 0, 1)).toBe(1);
  });

  test('identifies compact two-seat cars with or without hero/ prefix', () => {
    expect(compactCar('smart')).toBeTrue();
    expect(compactCar('hero/smart')).toBeTrue();
    expect(compactCar('microlino')).toBeTrue();
    expect(compactCar('hero/microlino')).toBeTrue();
    expect(compactCar('lanos')).toBeFalse();
    expect(compactCar(CYBER_MODEL)).toBeFalse();
    expect(compactCar(undefined)).toBeFalse();
  });
});

describe('RoomLink cars and seat sync', () => {
  test('populates cars from welcome and fires onCars before resolving', async () => {
    const initial: MovedCar = {
      key: 'parked:10,20',
      car: carA,
      spot: { x: 10, y: 1, z: 20, yaw: 0.5 },
      by: null,
    };
    let sawCars = 0;
    await withFakeRoom(
      link => {
        expect(sawCars).toBe(1);
        expect(link.cars.get('parked:10,20')).toEqual(initial);
      },
      {
        cars: [initial],
        beforeConnect: link => {
          link.onCars = () => {
            sawCars = link.cars.size;
          };
        },
      },
    );
  });

  test('drive switches cars, removes previous driven car, and clears driver seats', async () => {
    await withFakeRoom((link, socket) => {
      const events: string[] = [];
      link.onCars = () => events.push(`cars:${link.cars.size}`);
      link.onEvent = (_by, _at, e, key) =>
        events.push(`event:${e.k}:${key ?? ''}:${link.cars.has(key ?? '')}`);

      socket.receive({
        t: 'event',
        by: 0,
        at: 1,
        e: { k: 'drive', car: carA, key: null },
        key: 'room:1',
      });
      socket.receive({ t: 'event', by: 1, at: 2, e: { k: 'sit', driver: 0, place: 1 } });
      expect(link.cars.get('room:1')?.by).toBe(0);
      expect(link.players.get(1)?.seat).toEqual({ driver: 0, place: 1 });

      socket.receive({
        t: 'event',
        by: 0,
        at: 3,
        e: { k: 'drive', car: carB, key: 'parked:5,5' },
        key: 'parked:5,5',
      });
      expect(link.cars.has('room:1')).toBeFalse();
      expect(link.cars.get('parked:5,5')).toEqual({
        key: 'parked:5,5',
        car: carB,
        spot: null,
        by: 0,
      });
      expect(link.players.get(0)?.car).toEqual(carB);
      expect(link.players.get(1)?.seat).toBeNull();
      expect(events.slice(-2)).toEqual(['event:drive:parked:5,5:true', 'cars:1']);
    });
  });

  test('park evicts oldest stationary car past 64 and supports mid-drive fallback', async () => {
    await withFakeRoom((link, socket) => {
      for (let i = 0; i < 64; i++) {
        const key = `parked:${i},0`;
        socket.receive({ t: 'event', by: 0, at: i, e: { k: 'drive', car: carA, key }, key });
        socket.receive({
          t: 'event',
          by: 0,
          at: i,
          e: { k: 'park', spot: { x: i, y: 0, z: 0, yaw: 0 } },
          key,
        });
      }
      expect(link.cars.size).toBe(64);
      expect(link.cars.has('parked:0,0')).toBeTrue();

      // Player joins mid-drive: p.car is null, but cars map holds their driven car.
      link.players.get(1)!.car = null;
      link.cars.set('room:99', { key: 'room:99', car: carB, spot: null, by: 1 });
      socket.receive({ t: 'event', by: 0, at: 100, e: { k: 'sit', driver: 1, place: 2 } });
      socket.receive({
        t: 'event',
        by: 1,
        at: 101,
        e: { k: 'park', spot: { x: 99, y: 1, z: 2, yaw: 1 } },
        key: 'room:99',
      });

      expect(link.cars.size).toBe(64);
      expect(link.cars.has('parked:0,0')).toBeFalse();
      expect(link.cars.get('room:99')).toEqual({
        key: 'room:99',
        car: carB,
        spot: { x: 99, y: 1, z: 2, yaw: 1 },
        by: null,
      });
      expect(link.players.get(1)?.car).toBeNull();
      expect(link.players.get(0)?.seat).toBeNull();
    });
  });

  test('sit, stand, left, and denied update state and fire callbacks', async () => {
    await withFakeRoom((link, socket) => {
      const denied: Array<[number, string]> = [];
      let carsChanges = 0;
      link.denied = (id, why) => denied.push([id, why]);
      link.onCars = () => carsChanges++;

      socket.receive({ t: 'event', by: 0, at: 1, e: { k: 'sit', driver: 1, place: 2 } });
      expect(link.players.get(0)?.seat).toEqual({ driver: 1, place: 2 });
      socket.receive({ t: 'event', by: 0, at: 2, e: { k: 'stand' } });
      expect(link.players.get(0)?.seat).toBeNull();

      socket.receive({
        t: 'event',
        by: 1,
        at: 3,
        e: { k: 'drive', car: carA, key: null },
        key: 'room:7',
      });
      socket.receive({ t: 'event', by: 0, at: 4, e: { k: 'sit', driver: 1, place: 1 } });
      const beforeLeft = carsChanges;
      socket.receive({ t: 'left', id: 1 });
      expect(link.players.has(1)).toBeFalse();
      expect(link.cars.has('room:7')).toBeFalse();
      expect(link.players.get(0)?.seat).toBeNull();
      expect(carsChanges).toBe(beforeLeft + 1);

      socket.receive({ t: 'denied', id: 5, why: 'busy' });
      expect(denied).toEqual([[5, 'busy']]);
    });
  });

  test('wreck drops driven car, clears passenger seats, and fires onEvent before onCars', async () => {
    await withFakeRoom((link, socket) => {
      const log: string[] = [];
      link.onEvent = (_by, _at, e) => log.push(`event:${e.k}:${link.players.get(0)?.car === null}`);
      link.onCars = () => log.push(`cars:${link.cars.size}`);

      socket.receive({
        t: 'event',
        by: 0,
        at: 1,
        e: { k: 'drive', car: carA, key: 'parked:4,4' },
        key: 'parked:4,4',
      });
      socket.receive({ t: 'event', by: 1, at: 2, e: { k: 'sit', driver: 0, place: 1 } });
      log.length = 0;

      socket.receive({ t: 'event', by: 0, at: 3, e: { k: 'wreck' } });
      expect(link.cars.size).toBe(0);
      expect(link.players.get(0)?.car).toBeNull();
      expect(link.players.get(1)?.seat).toBeNull();
      expect(log).toEqual(['event:wreck:true', 'cars:0']);
    });
  });

  test('hydrates welcome.race, tracks race lifecycle events, and prunes leavers', async () => {
    const initial: RoomRace = {
      track: 1,
      startedBy: 1,
      goAt: 10_000,
      checkpoints: 4,
      players: [
        { id: 0, nextCp: 1, lastCpAt: 11_000, finishMs: null, dnf: false, left: false },
        { id: 1, nextCp: 4, lastCpAt: 12_000, finishMs: 2_000, dnf: false, left: false },
      ],
    };
    let onRaceCalls = 0;
    await withFakeRoom(
      (link, socket) => {
        expect(onRaceCalls).toBe(1);
        expect(link.race).toEqual(initial);

        socket.receive({ t: 'left', id: 1 });
        expect(onRaceCalls).toBe(2);
        expect(link.race?.players.find(p => p.id === 1)?.left).toBeTrue();

        socket.receive({ t: 'event', by: 0, at: 15_000, e: { k: 'raceDnf' } });
        expect(link.race?.players.find(p => p.id === 0)?.dnf).toBeTrue();

        socket.receive({ t: 'event', by: 0, at: 16_000, e: { k: 'raceCancel' } });
        expect(link.race).toBeNull();

        socket.receive({ t: 'player', player: player(2) });
        socket.receive({
          t: 'event',
          by: 0,
          at: 20_000,
          e: { k: 'raceStart', track: 0, checkpoints: 3 },
        });
        expect(link.race?.goAt).toBe(25_000);
        expect(link.race?.players.map(p => p.id)).toEqual([0, 2]);

        socket.receive({ t: 'event', by: 0, at: 26_000, e: { k: 'raceCp', cp: 0 } });
        expect(link.race?.players.find(p => p.id === 0)?.nextCp).toBe(1);
        socket.receive({ t: 'event', by: 0, at: 27_000, e: { k: 'raceCp', cp: 1 } });
        socket.receive({ t: 'event', by: 0, at: 28_500, e: { k: 'raceFinish' } });
        expect(link.race?.players.find(p => p.id === 0)?.finishMs).toBe(3_500);

        socket.receive({ t: 'left', id: 2 });
        expect(link.race?.players.map(p => p.id)).toEqual([0]);
      },
      {
        race: initial,
        beforeConnect: link => {
          link.onRace = () => onRaceCalls++;
        },
      },
    );
  });

  test('sends seen messages and falls back to WS relay with exact remote bitmask', async () => {
    await withFakeRoom((link, socket) => {
      socket.sent.length = 0;
      link.seen(12, 34, 'car');
      expect(socket.sent).toEqual([JSON.stringify({ t: 'seen', x: 12, z: 34, mode: 'car' })]);

      socket.sent.length = 0;
      expect(link.motionInterval()).toBe(100);
      link.move({
        x: 1,
        y: 2,
        z: 3,
        yaw: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        time: 5000,
        seq: 1,
        mode: 'foot',
        flags: 0,
        extra: [0, 0, 0, 0],
      });
      expect(socket.sent).toHaveLength(1);
      expect((socket.sent[0] as Uint8Array)[0]).toBe(1 << 1);
    });
  });
});
