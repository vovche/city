import { expect, test } from 'bun:test';
import { parseParams } from '../../src/app/params';

test('`at` moves the start of the player, and nonsense is ignored', () => {
  expect(parseParams('?at=1.5,-2,0.5', '/drive').at).toEqual({ x: 1.5, z: -2, yaw: 0.5 });
  expect(parseParams('?at=1,2', '/drive').at).toBeNull();
  expect(parseParams('?at=1,,3', '/drive').at).toBeNull();
  expect(parseParams('', '/drive').at).toBeNull();
});
