import { expect, test } from 'bun:test';
import { createTickLoop, MAX_TICKS_PER_FRAME } from '../../src/game/loop';

test('a slow device still moves: a long frame gives a bounded number of ticks', () => {
  let ticks = 0;
  const loop = createTickLoop(() => ticks++);
  loop.frame(0.4);
  expect(ticks).toBe(MAX_TICKS_PER_FRAME);
  loop.frame(5);
  expect(ticks).toBe(MAX_TICKS_PER_FRAME * 2);
  // Nothing of the stall is owed to the next frame.
  loop.frame(0);
  expect(ticks).toBe(MAX_TICKS_PER_FRAME * 2);
});
