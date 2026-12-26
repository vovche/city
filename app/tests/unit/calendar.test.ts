import { expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DAYS, parseMonthDay, today } from '../../src/calendar/calendar';
import {
  pickSpots,
  placeSpots,
  PLACING,
  roadPay,
  routeM,
  SPREAD,
} from '../../src/calendar/placement';
import { READING, readingMs } from '../../src/calendar/reading';
import POOL from '../../src/calendar/spots.json';
import { complete, parseBook, progressOf, solve, targets } from '../../src/calendar/quest';
import { isPrint } from '../../src/render/holiday-prints';
import { SHAPES } from '../../src/render/holiday-shapes';

const EXPECTED = [
  ...Array.from({ length: 7 }, (_, i) => `12-${25 + i}`),
  ...Array.from({ length: 15 }, (_, i) => `01-${String(i + 1).padStart(2, '0')}`),
];

test('every day from 25 December to 15 January has a playable quest', () => {
  expect(DAYS.map(d => d.day)).toEqual(EXPECTED);
  for (const day of DAYS) {
    expect(day.reward).toBeGreaterThan(0);
    expect(day.steps.length).toBeGreaterThanOrEqual(3);
    for (const step of targets(day)) {
      expect(SHAPES[step.shape] ?? isPrint(step.shape), `${day.day} ${step.shape}`).toBeTruthy();
      if (step.after && step.after !== 'none') expect(SHAPES[step.after]).toBeDefined();
      for (const ask of [step.ask, step.check])
        if (ask) expect(ask.options[ask.answer], `${day.day} ${ask.q}`).toBeDefined();
    }
  }
});

test('the date comes from the device or the address', () => {
  expect(today(new Date(2027, 0, 10), null)?.day.day).toBe('01-10');
  expect(today(new Date(2027, 0, 10), null)?.key).toBe('2027-01-10');
  expect(today(new Date(2027, 5, 1), '12-25')?.key).toBe('2027-12-25');
  expect(today(new Date(2027, 5, 1), null)).toBeNull();
  expect(parseMonthDay('01-10')).toBe('01-10');
  expect(parseMonthDay('02-29')).toBe('02-29');
  for (const bad of ['13-01', '04-31', '1-10', 'x', null]) expect(parseMonthDay(bad)).toBeNull();
});

test('the goal waits, a wrong answer does nothing, the reward is paid once', () => {
  const day = DAYS[0]!;
  const progress = { done: [] as number[], paid: false };
  const goal = day.steps.length;
  expect(solve(day, progress, goal)).toBeNull();
  const asked = day.steps.findIndex(s => s.ask);
  expect(solve(day, progress, asked, day.steps[asked]!.ask!.answer + 1)).toBeNull();
  day.steps.forEach((s, i) => expect(solve(day, progress, i, s.ask?.answer)).toBe(0));
  expect(solve(day, progress, 0)).toBeNull();
  expect(complete(day, progress)).toBe(false);
  expect(solve(day, progress, goal)).toBe(day.reward);
  expect(complete(day, progress)).toBe(true);
  expect(solve(day, progress, goal)).toBeNull();
});

test('saved progress survives, damage starts anew, old days are dropped', () => {
  const book = parseBook('{"2027-01-01":{"done":[0,0,"x",2],"paid":true},"z":{}}');
  expect(book).toEqual({ '2027-01-01': { done: [0, 2], paid: true } });
  expect(parseBook('not json')).toEqual({});
  for (let d = 10; d < 30; d++) progressOf(book, `2027-02-${d}`);
  expect(Object.keys(book).length).toBe(10);
  expect(book['2027-02-29']).toBeDefined();
});

const ROAD: [string, number[][]][] = [['street', [[-300, 0], [300, 0]]]]; // prettier-ignore
const ORIGIN = { x: 0, z: 0 };

test('placement is the same for the same date, beside the road and apart', () => {
  const a = placeSpots('2027-01-10', ORIGIN, ROAD, 6, () => true);
  expect(a).toEqual(placeSpots('2027-01-10', ORIGIN, ROAD, 6, () => true));
  expect(a).not.toEqual(placeSpots('2027-01-11', ORIGIN, ROAD, 6, () => true));
  expect(a.length).toBe(6);
  for (const [i, spot] of a.entries()) {
    expect(Math.abs(spot.z)).toBeCloseTo(PLACING.asideM);
    expect(Math.hypot(spot.x, spot.z)).toBeLessThanOrEqual(PLACING.maxM);
    for (const other of a.slice(i + 1))
      expect(Math.hypot(spot.x - other.x, spot.z - other.z)).toBeGreaterThanOrEqual(PLACING.apartM);
  }
});

test('nothing is placed behind a fence', () => {
  // A fence along one side of the road.
  const fenced = (_x: number, z: number, r: number): boolean => Math.abs(z - 4) > r;
  for (const spot of placeSpots('k', ORIGIN, ROAD, 8, fenced)) expect(spot.z).toBeLessThan(0);
});

const START = { x: 573.9, z: 356.9 };

test('the things of a day are spread over different areas, a way apart, the goal near', () => {
  for (const day of DAYS) {
    const goal = !!day.goal;
    const spots = pickSpots(`2027-${day.day}`, START, POOL, day.steps.length, goal);
    expect(spots).toEqual(pickSpots(`2027-${day.day}`, START, POOL, day.steps.length, goal));
    expect(spots.length, day.day).toBe(targets(day).length);
    expect(new Set(spots.map(s => s.area)).size).toBe(spots.length);
    for (const [i, a] of spots.entries())
      for (const b of spots.slice(i + 1))
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(SPREAD.apartM);
    const route = routeM(START, spots, goal);
    expect(route, day.day).toBeGreaterThan(2000);
    expect(route, day.day).toBeLessThan(30_000);
    expect(roadPay(route)).toBeGreaterThan(0);
  }
});

test('the reading time grows with the text, between its limits', () => {
  expect(readingMs('а')).toBe(READING.minMs);
  expect(readingMs('а'.repeat(200))).toBe(200 * READING.msPerChar);
  expect(readingMs('а'.repeat(5000))).toBe(READING.maxMs);
});

// The built map is not in git; where it is present, every candidate is still free of solid things.
const DRIVE = resolve(import.meta.dirname, '../../public/okhtyrka/drive.json');
test.skipIf(!existsSync(DRIVE))('the candidate spots have room in the built town', async () => {
  const { createCityCollision } = await import('../../src/drive/city-collision');
  const { parseDriveSurface } = await import('../../src/drive/drive');
  const collision = createCityCollision(parseDriveSurface(JSON.parse(readFileSync(DRIVE, 'utf8'))));
  const blocked = POOL.filter(s => !collision.isClear(s.x, s.z, PLACING.bodyM));
  expect(blocked).toEqual([]);
});
