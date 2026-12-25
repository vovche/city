import { expect, test } from 'bun:test';
import {
  createWorldFrame,
  localToGlobal,
  rebaseIfNeeded,
  toGlobal,
  toRender,
} from '../../src/app/world-frame';

test('a single-pack frame at the origin is an identity', () => {
  const frame = createWorldFrame();
  expect(toRender(frame, 10285.5, 2920.4)).toEqual({ x: 10285.5, z: 2920.4 });
  expect(toGlobal(frame, 10285.5, 2920.4)).toEqual({ x: 10285.5, z: 2920.4 });
});

test('render and global coordinates round-trip after an origin shift', () => {
  const frame = createWorldFrame(80000, -1000);
  const global = { x: 81234.5, z: -900.25 };
  const render = toRender(frame, global.x, global.z);
  expect(render).toEqual({ x: 1234.5, z: 99.75 });
  expect(toGlobal(frame, render.x, render.z)).toEqual(global);
});

test('rebase happens only after leaving the configured radius', () => {
  const frame = createWorldFrame(0, 0);
  expect(rebaseIfNeeded(frame, 3000, 2000)).toBeNull();
  expect(rebaseIfNeeded(frame, 4000, 0)).toBeNull();
  expect(rebaseIfNeeded(frame, 4001, 0)).toEqual({ originX: 4001, originZ: 0 });
});

test('pack-local positions map onto global metres through the anchor', () => {
  expect(localToGlobal({ x: 10000, z: 2000 }, -14.5, 920.25)).toEqual({
    x: 9985.5,
    z: 2920.25,
  });
});
