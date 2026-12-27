import { describe, expect, test } from 'bun:test';
import { natureMix, type NatureScene } from '../../src/nature/mix';
import { waterDistance } from '../../src/nature/sense';

const base: NatureScene = {
  month: 7,
  time: 'day',
  morning: false,
  weather: 'clear',
  waterM: 0,
  trees: 0,
  heightM: 0,
  shelter: 'open',
};
const levels = (change: Partial<NatureScene> = {}) => natureMix({ ...base, ...change }).levels;

describe('summer nature', () => {
  test('frogs are heard 20 m from water and fade with distance', () => {
    expect(levels({ waterM: 20 }).frogs).toBeGreaterThan(0.3);
    expect(levels({ waterM: 20 }).frogs).toBeLessThan(levels({ waterM: 6 }).frogs);
    expect(levels({ waterM: 40 }).frogs).toBe(0);
    expect(levels({ waterM: null }).frogs).toBe(0);
  });

  test('crickets at night and nightingales in the morning leave room for the frogs', () => {
    expect(levels()).toMatchObject({ crickets: 0, nightingales: 0 });
    const night = levels({ time: 'night' });
    const dawn = levels({ morning: true });
    expect(night.crickets).toBeGreaterThan(0);
    expect(night.crickets).toBeLessThan(night.frogs);
    expect(dawn.nightingales).toBeGreaterThan(0);
    expect(dawn.nightingales).toBeLessThan(dawn.frogs);
    expect(levels({ morning: true, trees: 80 }).nightingales).toBe(dawn.nightingales);
    expect(levels({ time: 'night', morning: true }).nightingales).toBe(0);
  });

  test('a wood has the same without frogs and river', () => {
    const wood = { waterM: null, trees: 80 };
    expect(levels({ ...wood, time: 'night' })).toMatchObject({ frogs: 0, stream: 0, crickets: 1 });
    expect(levels({ ...wood, morning: true }).nightingales).toBe(1);
    expect(levels({ waterM: null, trees: 15, time: 'night' }).crickets).toBe(0);
  });

  test('only in summer', () => {
    for (const month of [12, 1, 4, 9])
      expect(Object.values(levels({ month, time: 'night', trees: 80 })).every(v => v === 0)).toBe(
        true,
      );
  });

  test('cars, rooms, rain and height quieten', () => {
    const open = levels({ time: 'night' }).crickets;
    for (const change of [
      { shelter: 'car' },
      { shelter: 'indoor' },
      { weather: 'rain' },
      { weather: 'fog' },
      { heightM: 30 },
    ] as const)
      expect(levels({ time: 'night', ...change }).crickets).toBeLessThan(open);
    expect(natureMix({ ...base, shelter: 'car' }).lowpassHz).toBeLessThan(2000);
    expect(levels({ heightM: 100 }).frogs).toBe(0);
  });

  test('water distance is found on rings', () => {
    const river = (x: number) => x >= 100;
    expect(waterDistance(river, 101, 0)).toBe(0);
    expect(waterDistance(river, 80, 0)).toBe(20);
    expect(waterDistance(river, 40, 0)).toBeNull();
  });
});
