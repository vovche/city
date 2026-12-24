import { expect, test } from 'bun:test';
import { GROUND_TONE, otherSurfaces } from '../../src/render/city/ground/tones';
import { LOOK_KIND } from '../../src/render/city/look-kinds';
import { lookRule } from '../../src/render/city/look-rules';
import { GROUND_FRAGMENT } from '../../src/render/city/shaders/ground-fragment';

test('every flat material finds its kind of ground', () => {
  for (const [name, kind] of [
    ['road_major', 'mainRoad'],
    ['region_road_minor', 'asphalt'],
    ['yard_asphalt', 'asphalt'],
    ['asphalt_plain', 'asphalt'],
    ['road_marking', 'marking'],
    ['sidewalk', 'paving'],
    ['house_path', 'paving'],
    ['path', 'earth'],
    ['path_river_dirt', 'earth'],
    ['shoulder_dirt', 'earth'],
    ['road_gravel', 'gravel'],
    ['green_forest', 'soil'],
    ['ground_wet_bank', 'meadow'],
    ['green_meadow_b', 'meadow'],
    ['terrain', 'meadow'],
    ['ground_grass_1', 'lawn'],
    ['kerb_stone', 'surface'],
  ] as const)
    expect([name, lookRule({ name, image: null }).kind]).toEqual([name, LOOK_KIND[kind]]);
});

test('tones are reflectances of real ground', () => {
  for (const tone of Object.values(GROUND_TONE))
    for (const value of tone) {
      expect(value).toBeGreaterThan(0.015);
      expect(value).toBeLessThan(0.6);
    }
  const [r, g, b] = GROUND_TONE.lawn;
  expect(g).toBeGreaterThan(r);
  expect(r).toBeGreaterThan(b);
});

test('tint times average of the scan is the wanted tone', () => {
  const mean = [0.1, 0.2, 0.05] as const;
  const floats = otherSurfaces(() => ({ layer: 7, sizeM: 2, mean, rough: 0.9 }));
  expect(
    [floats[0]! * mean[0], floats[1]! * mean[1], floats[2]! * mean[2]].map(v => +v.toFixed(4)),
  ).toEqual([...GROUND_TONE.lawn]);
  expect(floats[3]).toBe(7);
});

test('the shader text has no holes', () => {
  expect(GROUND_FRAGMENT).not.toMatch(/undefined|NaN|\[object/);
});
