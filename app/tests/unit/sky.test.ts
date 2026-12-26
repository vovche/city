import { describe, expect, test } from 'bun:test';
import { OKHTYRKA_ORIGIN as here } from '../../src/app/geo';
import { siderealTime, toDirection } from '../../src/sky/astronomy';
import { CONSTELLATIONS, findStar, placeOf, STARS } from '../../src/sky/catalogue';
import { realSky } from '../../src/sky/real-sky';
import { moonAt, sunPosition } from '../../src/sky/solar';
import { okhtyrkaTime, skyInstant } from '../../src/sky/sky-time';
import {
  buildStarMap,
  cellOf,
  FACE_CELLS,
  OFFSET_FROM,
  OFFSET_SPAN,
  onFace,
  texelAt,
} from '../../src/sky/star-map';

const hourly = (day: number) =>
  Array.from({ length: 24 }, (_, hour) => new Date(Date.UTC(2026, 0, day, hour)));

describe('astronomy over Okhtyrka', () => {
  test('sidereal time at J2000', () => {
    expect(siderealTime(new Date(Date.UTC(2000, 0, 1, 12)), 0)).toBeCloseTo(280.46, 1);
  });

  test('Polaris stands in the north at the height of the latitude, all day and year', () => {
    const polaris = findStar('Полярна')!;
    for (const at of [...hourly(1), ...hourly(180)]) {
      const { azimuth, altitude } = placeOf(polaris, here, at);
      expect(Math.abs(altitude - here.lat)).toBeLessThan(0.8);
      expect(Math.min(azimuth, 360 - azimuth)).toBeLessThan(1.2);
      // North is -z on the map.
      expect(toDirection({ azimuth, altitude })[2]).toBeLessThan(-0.6);
    }
  });

  test('a star culminates in the south at 90 - latitude + declination', () => {
    const sirius = findStar('Sirius')!;
    const best = Array.from({ length: 1440 }, (_, minute) =>
      placeOf(sirius, here, new Date(Date.UTC(2026, 0, 15, 0, minute))),
    ).reduce((a, b) => (a.altitude > b.altitude ? a : b));
    expect(best.altitude).toBeCloseTo(90 - here.lat - 16.74, 0);
    expect(best.azimuth).toBeCloseTo(180, 0);
  });

  test('winter evenings show Orion, summer evenings the summer triangle', () => {
    const up = (name: string, month: number) =>
      placeOf(findStar(name)!, here, okhtyrkaTime(2026, month, 15, 22)).altitude;
    expect(up('Betelgeuse', 1)).toBeGreaterThan(30);
    expect(up('Betelgeuse', 7)).toBeLessThan(0);
    for (const name of ['Vega', 'Deneb', 'Altair']) expect(up(name, 7)).toBeGreaterThan(30);
  });

  test('Sun at the June solstice and known Moon phases', () => {
    expect(sunPosition(new Date(Date.UTC(2026, 5, 21, 9))).dec).toBeCloseTo(23.44, 1);
    const lit = (month: number, day: number, hour: number) =>
      moonAt(here, new Date(Date.UTC(2026, month - 1, day, hour))).illuminated;
    // Total solar eclipse of 12 August and total lunar eclipse of 3 March 2026.
    expect(lit(8, 12, 18)).toBeLessThan(0.005);
    expect(lit(3, 3, 12)).toBeGreaterThan(0.995);
  });

  test('at a total lunar eclipse the Moon stands opposite the Sun', () => {
    const { moon, sun } = realSky(new Date(Date.UTC(2026, 2, 3, 11, 34)));
    const dot = moon.direction.reduce((sum, v, i) => sum + v * sun[i]!, 0);
    expect(dot).toBeLessThan(-0.999);
  });

  test('the evening of the sky is 22:00 by the clock of Okhtyrka', () => {
    const now = new Date(Date.UTC(2026, 11, 26, 12));
    expect(skyInstant('today', now, null).toISOString()).toBe('2026-12-26T20:00:00.000Z');
    expect(skyInstant('summer', now, null).toISOString()).toBe('2026-07-15T19:00:00.000Z');
    expect(skyInstant('today', now, '03-01').toISOString()).toBe('2026-03-01T20:00:00.000Z');
  });
});

describe('catalogue', () => {
  test('bright stars and constellation figures', () => {
    expect(STARS.length).toBeGreaterThan(1500);
    expect(STARS.every(star => star.magnitude <= 5)).toBe(true);
    expect(STARS[0]!.name).toBe('Sirius');
    const bear = CONSTELLATIONS.find(one => one.id === 'UMa')!;
    expect(bear.title).toBe('Велика Ведмедиця');
    expect(bear.lines.length).toBeGreaterThan(0);
  });
});

describe('star map', () => {
  test('a star is read back from its cell', () => {
    const direction = toDirection({ azimuth: 33, altitude: 47 });
    const map = buildStarMap([{ direction, magnitude: 1, colour: 0.6 }]);
    const { face, column, row } = cellOf(direction);
    const at = texelAt(face, column, row) * 4;
    expect(map[at + 2]).toBeGreaterThan(0);
    const [u, v] = onFace(face, direction)!;
    const back = (value: number, cell: number) =>
      ((cell + (value / 255) * OFFSET_SPAN + OFFSET_FROM) / FACE_CELLS) * 2 - 1;
    expect(back(map[at]!, column)).toBeCloseTo(u, 3);
    expect(back(map[at + 1]!, row)).toBeCloseTo(v, 3);
  });
});
