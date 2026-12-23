import { expect, test } from 'bun:test';
import { parseParams } from '../../src/app/params';
import { cityStreamTuning, DEFAULT_TUNING, planStreaming } from '../../src/app/stream-policy';
import { zpFeatures } from '../../src/app/zp-look';
import {
  CITY_VIEW_DISTANCE_M,
  QUALITY_LABELS,
  QUALITY_SETTINGS,
  QUALITIES,
  resolveDefaultQuality,
  type Quality,
} from '../../src/render/quality-levels';

test('Film is opt-in for city settings and retains high rendering features', () => {
  expect(parseParams('?quality=film', '/drive').quality).toBe('film');
  expect(QUALITIES).toEqual(['low', 'medium', 'high', 'film']);
  expect(QUALITY_LABELS.film).toBe('Фільм');
  expect(resolveDefaultQuality('film', true)).toBe('film');
  expect(QUALITY_SETTINGS.film).toEqual(QUALITY_SETTINGS.high);
  expect(zpFeatures(true, 'film')).toEqual(zpFeatures(true, 'high'));
});

test('switching to Film upgrades intermediate tiles while keeping the outer ring simplified', () => {
  const params = parseParams('', '/drive');
  const tuning = (q: Quality) => cityStreamTuning(params, q, CITY_VIEW_DISTANCE_M[q]);
  expect(tuning('high').nearRadius).toBe(1400);
  const film = tuning('film');
  expect(film).toMatchObject({
    nearRadius: 2200,
    unloadNear: 2700,
    farRadius: 4200,
    unloadFar: 5200,
  });
  expect(
    planStreaming({
      tiles: [
        { id: 'middle', centre: [2000, 0], hasFar: true },
        { id: 'outer', centre: [4000, 0], hasFar: true },
      ],
      loaded: new Map([['middle', 'far']]),
      position: { x: 0, z: 0 },
      tuning: film,
    }).load,
  ).toEqual([
    { id: 'middle', variant: 'near' },
    { id: 'outer', variant: 'far' },
  ]);
  expect(tuning('high').farRadius).toBe(3000);
  expect(tuning('low').nearRadius).toBe(1400);
});

test('Film respects editor and explicit radii including explicit standard defaults', () => {
  const tuning = (query: string) => cityStreamTuning(parseParams(query, '/drive'), 'film', 4200);
  expect(cityStreamTuning(parseParams('', '/build'), 'film', 4200).nearRadius).toBe(450);
  expect(tuning('?radius=1400,4200,1900,5200')).toEqual(DEFAULT_TUNING);
  expect(tuning('?radius=600,1700,950,2400,1100')).toMatchObject({
    nearRadius: 600,
    aheadRadius: 1100,
    farRadius: 1700,
  });
  expect(tuning('?radius=bad').nearRadius).toBe(2200);
});
