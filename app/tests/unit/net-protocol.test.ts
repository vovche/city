import { sample } from '../../src/friends/smoothing';
import { expect, test } from 'bun:test';
import { decodeMotion, encodeMotion, isNewer, MOTION_BYTES } from '../../src/net/motion';
import type { Motion } from '../../src/net/motion';
import { cleanChat, cleanNick, readChoice, readToRoom } from '../../src/net/protocol';
import { parseRoomName, ROOM_NAME_COUNT, roomName } from '../../src/net/room-names';

const motion: Motion = {
  ...{ mode: 'car', flags: 9, seq: 65_535, time: 4_000_000_000 },
  ...{ x: -15_639.98, y: 112.34, z: 15_000.5, yaw: 6.1 },
  ...{ vx: -41.5, vy: 0.25, vz: 60 },
  extra: [1, -1, 0.5, 0],
};

test('motion survives the way there', () => {
  const bytes = encodeMotion(motion);
  expect(bytes.byteLength).toBe(MOTION_BYTES);
  const got = decodeMotion(bytes)!;
  for (const key of ['mode', 'flags', 'seq', 'time'] as const) expect(got[key]).toBe(motion[key]);
  for (const key of ['x', 'y', 'z', 'yaw', 'vx', 'vy', 'vz'] as const)
    expect(Math.abs(got[key] - motion[key])).toBeLessThan(0.011);
  got.extra.forEach((v, i) => expect(v).toBeCloseTo(motion.extra[i]!, 1));
});

test('an angle just under a full turn and broken numbers', () => {
  const full = decodeMotion(encodeMotion({ ...motion, yaw: -1e-9 }))!;
  expect(Math.abs(Math.sin(full.yaw))).toBeLessThan(1e-3);
  const broken = decodeMotion(encodeMotion({ ...motion, x: NaN, yaw: Infinity, vx: 1e9 }))!;
  expect([broken.x, broken.yaw]).toEqual([0, 0]);
  expect(broken.vx).toBeCloseTo(327.67);
  expect(decodeMotion(new Uint8Array(MOTION_BYTES - 1))).toBeNull();
  expect(decodeMotion(new Uint8Array(MOTION_BYTES).fill(255))).toBeNull();
});

test('a view into a bigger buffer is read at its place', () => {
  const frame = new Uint8Array(MOTION_BYTES + 1);
  frame.set(encodeMotion(motion), 1);
  expect(decodeMotion(frame.subarray(1))!.flags).toBe(9);
});

test('newer packets over the wrap', () => {
  expect(isNewer(1, 65_535)).toBeTrue();
  expect(isNewer(65_535, 1)).toBeFalse();
  expect(isNewer(5, 5)).toBeFalse();
});

test('every name of a room is its own and can be typed back', () => {
  const names = Array.from({ length: ROOM_NAME_COUNT }, (_, i) => roomName(i));
  expect(ROOM_NAME_COUNT).toBeGreaterThan(1500);
  expect(new Set(names.map(n => n.slug)).size).toBe(ROOM_NAME_COUNT);
  for (const { name, slug } of names) {
    expect(slug).toMatch(/^[a-z]+-[a-z]+$/);
    expect(parseRoomName(name)?.slug).toBe(slug);
  }
  expect(names[0]!.name).toBe('Зелений бобер');
  expect(parseRoomName('  зелений   БОБЕР ')?.slug).toBe('zelenyi-bober');
  expect(parseRoomName('zelenyi-bober')?.name).toBe('Зелений бобер');
  expect(parseRoomName("жовтий хом'як")?.name).toBe('Жовтий хом’як');
  expect(parseRoomName('зелена бобер')).toBeNull();
  expect(parseRoomName('')).toBeNull();
});

test('nicks and chat are cleaned', () => {
  expect(cleanNick('  Синій   Їжак ')).toBe('Синій Їжак');
  expect(cleanNick('Дуже довге прізвисько тут')!.length).toBeLessThanOrEqual(16);
  expect(cleanNick('<b>')).toBeNull();
  expect(cleanNick('\u202e')).toBeNull();
  expect(cleanChat('привіт\n\u202eсвіт')).toBe('привіт світ');
  expect(cleanChat(' \n ')).toBeNull();
  expect(cleanChat('я'.repeat(500))!.length).toBe(200);
});

const event = (e: unknown): string => JSON.stringify({ t: 'event', id: 1, e });

test('messages are taken only whole and valid', () => {
  const hello = { t: 'hello', v: 1, nick: 'Їжак', look: { body: 'youth', skin: 2 }, map: 'M61' };
  expect(readToRoom(JSON.stringify({ ...hello, code: '0042', extra: 1 }))).toEqual({
    ...{ ...hello, t: 'hello', code: '0042' },
    ...{ key: undefined, resume: undefined },
  });
  const car = { kind: 'sedan', paint: 3, model: 'lanos' };
  expect(readToRoom(event({ k: 'drive', car, key: 'p:12' }))).not.toBeNull();
  const bad = [
    '',
    '[]',
    JSON.stringify({ ...hello, code: '42' }),
    JSON.stringify({ ...hello, look: { body: '<script>' } }),
    JSON.stringify({ t: 'signal', to: 8, data: '' }),
    JSON.stringify({ t: 'signal', to: 1, data: 'x'.repeat(10_001) }),
    JSON.stringify({ t: 'seen', x: 1e9, z: 0, mode: 'car' }),
    event({ k: 'sit', driver: 0, place: 0 }),
    event({ k: 'park', spot: { x: 0, y: 0, z: null, yaw: 0 } }),
    event({ k: 'win' }),
  ];
  for (const text of bad) expect(readToRoom(text)).toBeNull();
});

test('the choice of a room', () => {
  const choice = { mode: 'peace', time: 'dusk', weather: 'rain', map: 'M61' } as const;
  expect(readChoice({ ...choice, season: 'winter' })?.season).toBe('winter');
  expect(readChoice({ ...choice, season: 'autumn' })).toBeNull();
  expect(readChoice({ ...choice, x: 1 })).toEqual(choice);
  expect(readChoice({ ...choice, mode: 'war' })).toBeNull();
});

test('relay interpolates across north and coasts for a quarter second at most', () => {
  const a = { ...motion, x: 0, vx: 4, yaw: Math.PI * 2 - 0.1 };
  const b = { ...a, x: 1, yaw: 0.1 };
  const queue = [
    { m: a, at: 0 },
    { m: b, at: 100 },
  ];
  expect(sample(queue, 250).x).toBeCloseTo(0.5);
  expect(sample(queue, 250).yaw).toBeCloseTo(Math.PI * 2);
  expect(sample(queue, 400).x).toBeCloseTo(1.4);
  expect(sample(queue, 2000).x).toBeCloseTo(2);
  expect(queue).toHaveLength(1);
});

test('relay never slides through the town on a teleport or vehicle change', () => {
  const before = { m: motion, at: 0 };
  for (const after of [
    { ...motion, x: 500 },
    { ...motion, mode: 'foot' as const, x: motion.x + 1 },
  ]) {
    const queue = [before, { m: after, at: 100 }];
    expect(sample(queue, 299)).toBe(motion);
    expect(sample(queue, 300).mode).toBe(after.mode);
  }
});
