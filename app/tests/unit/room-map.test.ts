import { expect, test } from 'bun:test';
import { tiles } from '../../../map.lock.json';
import { OKHTYRKA, TOWNS } from '../../src/app/town';
import { readChoice } from '../../src/net/protocol';
import { roomMap } from '../../src/net/room-link';

test('every town has its own map of a room, and the server accepts its name', () => {
  const maps = TOWNS.map(roomMap);
  expect(new Set(maps).size).toBe(TOWNS.length);
  for (const map of maps)
    expect(readChoice({ mode: 'peace', time: 'day', weather: 'clear', map })?.map).toBe(map);
});

test('a room in Okhtyrka is open to a game from before the towns', () => {
  expect(roomMap(OKHTYRKA)).toBe(tiles.content.slice(0, 32));
});
