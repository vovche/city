import { describe, expect, test } from 'bun:test';
import { createDayClock, DAY_CYCLE_S } from '../../src/app/day-clock';
import { parseParams } from '../../src/app/params';
import { HOUR_LOOKS, mixLook, sunSwapped } from '../../src/render/light/hour-look';
import { loadPreferences, PREFERENCES_KEY } from '../../src/ui/preferences';

describe('day clock', () => {
  test('a full day of «Авто» is 24 minutes', () => {
    expect(DAY_CYCLE_S.day + DAY_CYCLE_S.dusk + DAY_CYCLE_S.night).toBe(24 * 60);
  });

  test('the three hours follow each other', () => {
    const clock = createDayClock('day');
    expect(clock.step('auto', DAY_CYCLE_S.day - 1)).toBe('day');
    expect(clock.step('auto', 1)).toBe('dusk');
    expect(clock.step('auto', DAY_CYCLE_S.dusk)).toBe('night');
    expect(clock.step('auto', DAY_CYCLE_S.night)).toBe('day');
  });

  test('«Авто» starts from the chosen hour with its whole length', () => {
    const clock = createDayClock('day');
    expect(clock.step('night', 100)).toBe('night');
    expect(clock.step('auto', DAY_CYCLE_S.night - 1)).toBe('night');
    expect(clock.step('auto', 1)).toBe('day');
  });
});

describe('between two hours', () => {
  const { day, night, dusk } = HOUR_LOOKS;

  test('the ends are the hours themselves', () => {
    expect(mixLook(day, night, 0)).toBe(day);
    expect(mixLook(day, night, 1)).toBe(night);
  });

  test('the sun is out when the shadows turn', () => {
    expect(sunSwapped(0.49)).toBe(false);
    expect(sunSwapped(0.5)).toBe(true);
    const middle = mixLook(day, dusk, 0.5);
    expect(middle.sun).toEqual([0, 0, 0]);
    expect(middle.towards).toBe(dusk.towards);
    expect(mixLook(day, dusk, 0.49).towards).toBe(day.towards);
    expect(middle.lamp).toBeCloseTo(dusk.lamp / 2);
  });

  test('a change may turn back halfway', () => {
    const half = mixLook(day, night, 0.3);
    expect(mixLook(half, day, 0)).toBe(half);
    expect(mixLook(half, day, 1)).toBe(day);
  });
});

describe('«Авто» as a choice', () => {
  test('saved and from the address, starting in the day', () => {
    const storage = {
      getItem: (key: string) => (key === PREFERENCES_KEY ? '{"time":"auto"}' : null),
      setItem: () => {},
    };
    const saved = loadPreferences(storage);
    expect(parseParams('', '/drive', saved)).toMatchObject({ timeChoice: 'auto', time: 'day' });
    expect(parseParams('?time=night', '/drive', saved)).toMatchObject({
      timeChoice: 'night',
      time: 'night',
    });
    expect(parseParams('?time=auto').timeChoice).toBe('auto');
  });
});
