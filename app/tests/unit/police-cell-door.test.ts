import { expect, test } from 'bun:test';
import {
  isLocked,
  lockedDoor,
  stepCellDoor,
  type CellDoorState,
} from '../../src/site/police/door-state';

const run = (state: CellDoorState, open: boolean, seconds: number): CellDoorState => {
  for (let t = 0; t < seconds; t += 0.05) state = stepCellDoor(state, open, 0.05);
  return state;
};

test('the bolt is drawn before the door swings open', () => {
  const first = stepCellDoor(lockedDoor(), true, 0.1);
  expect(first.swing).toBe(0);
  expect(isLocked(first)).toBe(false);
  expect(run(first, true, 2)).toEqual({ swing: 1, bolt: 0 });
});

test('the door is locked again only once shut and bolted', () => {
  let state = run(lockedDoor(), true, 2);
  state = stepCellDoor(state, false, 0.2);
  expect(state.swing).toBeLessThan(1);
  expect(state.bolt).toBe(0);
  expect(isLocked(state)).toBe(false);
  expect(isLocked(run(state, false, 2))).toBe(true);
});
