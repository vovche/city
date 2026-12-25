import { expect, test } from 'bun:test';
import { cellCorner, cellOf, parsePacket, readPacket, type Packet } from '../../src/stats/packet';

const about = { v: 1, build: 'cdaec29+', map: 'M61', device: 'desk', quality: 'high' } as const;
const tally = {
  modes: { foot: 20 },
  deeds: { tow: 1 },
  cells: [[52_000, 'foot', 20]] as [number, string, number][],
  stuck: [[570, 360, 'push', 1]] as [number, number, string, number][],
  fps: [58.5, 0.02] as [number, number],
  errors: {},
  firsts: ['moved'],
};
const part: Packet = { ...about, kind: 'part', tally };

test('valid packets pass unchanged', () => {
  const session = {
    seconds: 700,
    loadS: null,
    end: 'crash',
    last: 'calm',
    cell: 7,
    used: [],
  } as const;
  const opening = { page: 'start', visit: 'new', day: 0, from: 't.me', hour: 23 } as const;
  for (const packet of [
    part,
    { ...about, kind: 'open', ...opening },
    { ...about, kind: 'tail', tally, session },
  ])
    expect(parsePacket(JSON.stringify(packet))).toEqual(packet as unknown as Packet);
});

test('unknown fields are dropped', () => {
  const packet = readPacket({ ...part, nick: 'x', tally: { ...tally, chat: 'x' } });
  expect(packet).toEqual(part);
});

test('broken packets are refused', () => {
  const broken = [
    null,
    [],
    { ...part, v: 2 },
    { ...part, kind: 'other' },
    { ...part, build: '<b>' },
    { ...about, kind: 'open', page: 'start' },
    { ...about, kind: 'open', page: 'start', visit: 'new', day: 0, from: 'A b', hour: 1 },
    { ...about, kind: 'open', page: 'start', visit: 'new', day: 0, from: null, hour: 24 },
    { ...about, kind: 'tail', tally },
    ...[
      { modes: { foot: -1 } },
      { modes: { foot: 1e9 } },
      { modes: { 'Some One': 1 } },
      { modes: { __proto__x: 1 } },
      { deeds: { tow: 1.5 } },
      { cells: [[-1, 'foot', 1]] },
      { cells: Array.from({ length: 31 }, () => [1, 'foot', 1]) },
      { stuck: [[1e6, 0, 'push', 1]] },
      { fps: [60] },
      { firsts: ['Not a name'] },
    ].map(change => ({ ...part, tally: { ...tally, ...change } })),
  ];
  for (const packet of broken) expect(readPacket(packet)).toBeNull();
  expect(parsePacket('{')).toBeNull();
});

test('squares cover the map', () => {
  const cell = cellOf(573.9, 356.9)!;
  expect(cellCorner(cell)).toEqual({ x: 500, z: 300 });
  expect(cellOf(-16_000, -16_000)).toBe(0);
  expect(cellOf(16_000, 0)).toBeNull();
  expect(cellOf(NaN, 0)).toBeNull();
});
