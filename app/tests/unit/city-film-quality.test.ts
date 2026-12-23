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

test('the top quality level is High and the old film URL alias maps to it', () => {
  expect(parseParams('?quality=film', '/drive').quality).toBe('high');
  expect(parseParams('?quality=high', '/drive').quality).toBe('high');
  expect(QUALITIES).toEqual(['low', 'medium', 'high']);
  expect(QUALITY_LABELS.high).toBe('Висока');
  expect(QUALITY_SETTINGS.high).toEqual({
    scaling: expect.any(Function),
    shadows: true,
    anisotropy: 8,
  });
  expect(resolveDefaultQuality('high', true)).toBe('high');
  expect(zpFeatures(true, 'high').trees).toBe(true);
  expect(zpFeatures(true, 'medium').trees).toBe(true);
});

test('High uses the former film radii and upgrades intermediate tiles', () => {
  const params = parseParams('', '/drive');
  const tuning = (q: Quality) => cityStreamTuning(params, q, CITY_VIEW_DISTANCE_M[q]);
  const high = tuning('high');
  expect(high).toMatchObject({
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
      tuning: high,
    }).load,
  ).toEqual([
    { id: 'middle', variant: 'near' },
    { id: 'outer', variant: 'far' },
  ]);
  expect(tuning('medium').farRadius).toBe(2400);
  expect(tuning('medium').nearRadius).toBe(1400);
  expect(tuning('low').nearRadius).toBe(1400);
});

test('High respects editor and explicit radii including explicit standard defaults', () => {
  const tuning = (query: string) => cityStreamTuning(parseParams(query, '/drive'), 'high', 4200);
  expect(cityStreamTuning(parseParams('', '/build'), 'high', 4200).nearRadius).toBe(450);
  expect(tuning('?radius=1400,4200,1900,5200')).toEqual(DEFAULT_TUNING);
  expect(tuning('?radius=600,1700,950,2400,1100')).toMatchObject({
    nearRadius: 600,
    aheadRadius: 1100,
    farRadius: 1700,
  });
  expect(tuning('?radius=bad').nearRadius).toBe(2200);
});
