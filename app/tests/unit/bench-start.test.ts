import { expect, test } from 'bun:test';
import { median, startProfile, starts } from '../../tools/bench-start';

test('a startup comparison alternates the order of the two builds', () => {
  expect(starts(3, false)).toEqual(['current', 'current', 'current']);
  expect(starts(2, true)).toEqual(['baseline', 'current', 'current', 'baseline']);
  for (const value of [0, -2, 1.5, Infinity, NaN, 51]) expect(() => starts(value, true)).toThrow();
});

test('summarise even and odd timings without reordering samples', () => {
  const times = [1000, 100, 8, 24];
  expect(median(times)).toBe(62);
  expect(times[0]).toBe(1000);
  expect(median([12, 8, 9])).toBe(9);
  for (const values of [[], [NaN], [Infinity], [-1, 21]]) expect(() => median(values)).toThrow();
});

test('the phone profile keeps the route stable and declares the touch and network settings', () => {
  const computer = startProfile(false, 0);
  expect(computer.route).toBe(
    '/drive?quality=high&date=06-15&weather=clear&time=day&touch=0&webgpu=0',
  );
  expect(computer.viewport).toEqual({ width: 1280, height: 720 });
  expect(computer.deviceScaleFactor).toBe(1);
  expect(computer.hasTouch).toBe(false);
  expect(computer.latencyMs).toBe(0);
  expect(startProfile(true, 50)).toEqual({
    route: '/drive?quality=low&date=06-15&weather=clear&time=day&touch=1&webgpu=0',
    viewport: { width: 414, height: 715 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    latencyMs: 50,
  });
  for (const value of [-1, NaN, Infinity]) expect(() => startProfile(true, value)).toThrow();
});
