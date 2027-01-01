import { expect, test } from 'bun:test';
import { figureHeight, STREET_GIRLS, waveAt, yawTo } from '../../src/app/street-girls';
import { PLAYER_BODIES } from '../../src/render/avatars/player-wardrobe';

const TALLEST_M = Math.max(...Object.values(PLAYER_BODIES).map(body => body.heightM));

test('the girls are 1.49 m and 1.65 m tall', () => {
  expect(STREET_GIRLS.map(girl => girl.heightM)).toEqual([1.49, 1.65]);
  for (const girl of STREET_GIRLS) {
    // The renderer scales a body by height / tallest.
    const drawn = PLAYER_BODIES[girl.look.body].heightM * (figureHeight(girl) / TALLEST_M);
    expect(drawn).toBeCloseTo(girl.heightM, 6);
  }
});

test('they wear their winter clothes', () => {
  for (const { look } of STREET_GIRLS) {
    expect(look.outer).toBe('jacket');
    expect(look.hat).toBe('beanie');
    expect(look.shoes).toBe('boots');
    expect(look.neck).toBe('scarf');
  }
});

test('they wave, rest and wave again', () => {
  expect(waveAt(-0.1)).toBeNull();
  expect(waveAt(1)).toBe('wave');
  expect(waveAt(7)).toBeNull();
  expect(waveAt(9)).toBe('wave');
  expect(waveAt(17)).toBe('wave_both');
});

test('a body looks to -z at yaw 0', () => {
  expect(yawTo({ x: 0, z: 0 }, { x: 0, z: -5 })).toBeCloseTo(0);
  expect(yawTo({ x: 0, z: 0 }, { x: -5, z: 0 })).toBeCloseTo(Math.PI / 2);
});
