import { expect, test } from 'bun:test';
import { createCollector } from '../../src/stats/collect';
import { readPacket } from '../../src/stats/packet';
import { createStuckWatch, type StuckSample } from '../../src/stats/stuck';

const DT = 1 / 60;

test('a window adds up time, squares and frames', () => {
  const collector = createCollector();
  for (let i = 0; i < 600; i++)
    collector.frame(DT, { mode: i < 480 ? 'car' : 'foot', x: 50, z: 50, active: true });
  const { modes, cells, fps } = collector.tally();
  expect(modes).toEqual({ car: 8, foot: 2 });
  expect(cells.map(([, mode, s]) => [mode, s])).toEqual([
    ['car', 8],
    ['foot', 2],
  ]);
  expect(fps).toEqual([60, 0]);
  collector.reset();
  expect(collector.active()).toBeFalse();
  expect(collector.tally().cells).toEqual([]);
});

test('standing idle is not play', () => {
  const collector = createCollector();
  for (let i = 0; i < 600; i++) collector.frame(DT, { mode: 'foot', x: 0, z: 0, active: false });
  expect(collector.active()).toBeFalse();
});

test('a long wild window still makes a packet the server takes', () => {
  const collector = createCollector();
  for (let i = 0; i < 9000; i++)
    collector.frame(0.03, { mode: 'heli', x: -15_000 + i * 3, z: i, active: true });
  for (let i = 0; i < 50; i++) {
    collector.stuck(i * 40, 0, 'push');
    collector.error(`kind-${'abcdefghij'[i % 10]}`);
    collector.deed('tow');
  }
  const about = { v: 1, build: 'dev', map: '', device: 'touch', quality: 'low' };
  const packet = { ...about, kind: 'part', tally: collector.tally() };
  expect(readPacket(packet)).not.toBeNull();
  expect(JSON.stringify(packet).length).toBeLessThan(2048);
});

const still: StuckSample = { x: 0, y: 0, z: 0, ground: 0, pushing: true };
const run = (watch: ReturnType<typeof createStuckWatch>, s: number, sample: StuckSample) =>
  Array.from({ length: Math.round(s / DT) }, () => watch.step(DT, sample)).filter(Boolean);

test('pushing against a wall is told once', () => {
  const watch = createStuckWatch();
  expect(run(watch, 4, still)).toEqual([]);
  expect(run(watch, 10, still)).toEqual(['push']);
  run(watch, 1, { ...still, pushing: false });
  expect(run(watch, 10, still)).toEqual([]);
  run(watch, 1, { ...still, x: 5 });
  expect(run(watch, 10, { ...still, x: 5 })).toEqual(['push']);
});

test('standing without a key and slow walking are no trouble', () => {
  const watch = createStuckWatch();
  expect(run(watch, 20, { ...still, pushing: false })).toEqual([]);
  for (let i = 0; i < 1200; i++) expect(watch.step(DT, { ...still, x: i * 0.01 })).toBeNull();
});

test('a fall under the map and two rescues at one place', () => {
  const watch = createStuckWatch();
  const under = { ...still, y: -20, pushing: false };
  expect(run(watch, 2, under)).toEqual(['under']);
  expect(run(watch, 1, { ...under, ground: null })).toEqual([]);
  expect(watch.rescued(0, 0)).toBeNull();
  run(watch, 30, { ...still, pushing: false });
  expect(watch.rescued(10, 0)).toBe('again');
  run(watch, 130, { ...still, pushing: false });
  expect(watch.rescued(10, 0)).toBeNull();
});
