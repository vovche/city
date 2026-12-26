import { describe, expect, test } from 'bun:test';
import { stopLimitProblems } from '../../src/bus/limits';
import { busLines, busTime, NETWORK, setBusClock } from '../../src/bus/network';
import {
  boarding,
  freePlace,
  mayAlight,
  otherPlace,
  turnPlace,
  waitText,
} from '../../src/bus/ride';
import { placesOf } from '../../src/bus/seats';

describe('stops', () => {
  test('no settlement has more than it may', () => {
    expect(stopLimitProblems(NETWORK)).toEqual([]);
    const many = [1, 2, 3].map(i => ({ ...NETWORK.stops[0]!, id: `v${i}`, settlement: 'Село' }));
    many.forEach(stop => (stop.settlementKind = 'village'));
    expect(stopLimitProblems({ stops: many, routes: [] })).toEqual(['Село: 3 > 2']);
  });

  test('every stop is beside every loop that calls at it', () => {
    for (const line of busLines())
      for (const entry of line.route.stops) {
        const stop = NETWORK.stops.find(s => s.id === entry.stop)!;
        const at = line.path.at(entry.s);
        expect(Math.hypot(at.x - stop.x, at.z - stop.z)).toBeLessThan(
          stop.id === 'station' ? 50 : 16,
        );
      }
  });
});

describe('timetable', () => {
  test('is a function of time and repeats each cycle', () => {
    for (const line of busLines()) {
      expect(line.state(1, 12345)).toEqual(line.state(1, 12345));
      expect(line.state(0, 100).s).toBeCloseTo(line.state(0, 100 + line.cycle).s, 3);
    }
  });

  test('a bus moves along without jumps, no faster than its limit', () => {
    for (const line of busLines()) {
      let last = line.state(0, 0).s;
      for (let t = 0.5; t < line.cycle; t += 0.5) {
        const now = line.state(0, t);
        const moved = (now.s - last + line.path.length) % line.path.length;
        expect(moved).toBeLessThan(18 * 0.5 + 0.5);
        expect(now.speed).toBeLessThanOrEqual(18.001);
        last = now.s;
      }
    }
  });

  test('it stands with open doors when the hint says it is there', () => {
    for (const line of busLines())
      line.route.stops.forEach((entry, i) => {
        const { bus, seconds } = line.nextAt(i, 1000);
        const there = line.state(bus, 1000 + seconds + (seconds ? 4 : 0));
        expect(there.stop).toBe(i);
        expect(there.s).toBeCloseTo(entry.s, 3);
        if (seconds) expect(there.doors).toBe(1);
        expect(there.speed).toBe(0);
      });
  });
});

describe('ride', () => {
  const moving = { s: 0, speed: 9, stop: null, next: 1, doors: 0, left: 30 };
  const standing = { ...moving, speed: 0, stop: 1, doors: 1 };

  test('boarding needs open doors, money and a place', () => {
    expect(boarding(moving, 100, 40, 0)).toBe('doors');
    expect(boarding(standing, 39, 40, 0)).toBe('money');
    expect(boarding(standing, 40, 40, null)).toBe('full');
    expect(boarding(standing, 40, 40, 0)).toBeNull();
  });

  test('nobody gets off between stops', () => {
    expect(mayAlight(moving)).toBe(false);
    expect(mayAlight({ ...standing, doors: 0 })).toBe(false);
    expect(mayAlight(standing)).toBe(true);
  });

  test('places: several, taken ones are skipped, sit and stand', () => {
    const places = placesOf('intercity');
    expect(places.filter(p => p.seated).length).toBeGreaterThan(12);
    expect(freePlace('city', new Set([0]))).toBe(1);
    const up = turnPlace('city', 0);
    expect(placesOf('city')[up]!.seated).toBe(false);
    expect(placesOf('city')[turnPlace('city', up)]!.seated).toBe(true);
    expect(otherPlace('city', 0, 1, true, new Set([1]))).toBe(2);
  });

  test('wait text', () => {
    expect(waitText(0)).toBe('вже тут');
    expect(waitText(80)).toBe('через 1 хв 20 с');
  });

  test('setBusClock overrides busTime and null restores wall clock', () => {
    try {
      setBusClock(() => 1234.5);
      expect(busTime()).toBe(1234.5);
      setBusClock(null);
      expect(Math.abs(busTime() - Date.now() / 1000)).toBeLessThan(1);
    } finally {
      setBusClock(null);
    }
  });
});
