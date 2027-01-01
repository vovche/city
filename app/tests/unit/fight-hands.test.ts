import { expect, test } from 'bun:test';
import { createHands, GUARD_KEYS, HIT_KEYS, WAY_KEYS } from '../../src/fight/hands';
import { createArenaRecord } from '../../src/fight/record';

test('ways are held, blows and steps are told once', () => {
  const hands = createHands();
  hands.way('right', true, 1);
  hands.hit('rk');
  expect(hands.take()).toMatchObject({ forward: 1, pressed: 'rk', dash: 0 });
  expect(hands.take()).toMatchObject({ forward: 1, pressed: null });
  hands.way('right', false, 1.1);
  hands.way('right', true, 1.2);
  expect(hands.take()).toMatchObject({ forward: 1, dash: 1 });
  expect(hands.take()).toMatchObject({ forward: 1, dash: 0 });
  hands.way('right', false, 1.3);
  hands.way('left', true, 2);
  hands.way('left', false, 2.1);
  hands.way('left', true, 2.6);
  expect(hands.take()).toMatchObject({ forward: -1, dash: 0 });
});

test('up is a step into the picture, a second tap down one out of it', () => {
  const hands = createHands();
  hands.way('up', true, 1);
  expect(hands.take().side).toBe(1);
  expect(hands.take().side).toBe(0);
  hands.way('down', true, 2);
  expect(hands.take()).toMatchObject({ low: true, side: 0 });
  hands.way('down', false, 2.05);
  hands.way('down', true, 2.15);
  expect(hands.take()).toMatchObject({ low: false, side: -1 });
  hands.guard(true);
  expect(hands.take()).toMatchObject({ low: true, guard: true });
  hands.drop();
  expect(hands.take()).toMatchObject({ low: false, guard: false, forward: 0, pressed: null });
});

test('no key does two things', () => {
  const all = [...Object.keys(WAY_KEYS), ...Object.keys(HIT_KEYS), ...GUARD_KEYS];
  expect(new Set(all).size).toBe(all.length);
});

test('wins in a row are kept, a loss ends the row but not the best one', () => {
  const kept = new Map<string, string>();
  const storage = {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  };
  const record = createArenaRecord(storage);
  expect([record.keep(true), record.keep(true), record.keep(false)]).toEqual([true, true, false]);
  const again = createArenaRecord(storage);
  expect([again.row(), again.best()]).toEqual([0, 2]);
  expect(again.keep(true)).toBe(false);
  kept.set('bell.arena', 'x -5');
  expect(createArenaRecord(storage).best()).toBe(0);
  const full = {
    getItem: () => null,
    setItem: () => {
      throw new Error('full');
    },
  };
  expect(createArenaRecord(full).keep(true)).toBe(true);
});
