// P4 appearance indices: defaults, clamping, presets and persistence. Randomness is only asserted for range validity.
import { describe, expect, test } from 'bun:test';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import {
  APPEARANCE_HAIRS,
  APPEARANCE_PANTS,
  APPEARANCE_SHIRTS,
  APPEARANCE_SKINS,
  APPEARANCE_PRESETS,
  DEFAULT_APPEARANCE,
  appearanceFromIndices,
  loadAppearance,
  normalizeAppearance,
  randomAppearance,
  saveAppearance,
} from '../../src/render/avatars/appearance';

function storage(): { store: Record<string, string> } & {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
} {
  const store: Record<string, string> = {};
  return {
    store,
    getItem: key => store[key] ?? null,
    setItem: (key, value) => {
      store[key] = value;
    },
  };
}

describe('appearance indices', () => {
  test('defaults are zeros and render without throwing', () => {
    expect(DEFAULT_APPEARANCE).toEqual({ shirt: 0, pants: 0, skin: 0, hair: 0 });
    const look = appearanceFromIndices(DEFAULT_APPEARANCE);
    for (const lane of [look.shirt, look.pants, look.skin, look.hair]) {
      expect(lane).toBeInstanceOf(Color3);
    }
  });
  test('garbage normalizes to zeros, edges clamp', () => {
    expect(normalizeAppearance(null)).toEqual(DEFAULT_APPEARANCE);
    expect(normalizeAppearance({ shirt: 999, pants: -1, skin: 1.9, hair: 'x' })).toEqual({
      shirt: APPEARANCE_SHIRTS.length - 1,
      pants: 0,
      skin: 1,
      hair: 0,
    });
  });
  test('presets are valid and differ from each other', () => {
    expect(APPEARANCE_PRESETS.length).toBeGreaterThanOrEqual(3);
    const keys = new Set(APPEARANCE_PRESETS.map(p => JSON.stringify(p.indices)));
    expect(keys.size).toBe(APPEARANCE_PRESETS.length);
    for (const preset of APPEARANCE_PRESETS) {
      expect(normalizeAppearance(preset.indices)).toEqual(preset.indices);
    }
  });
  test('random looks stay in palette ranges', () => {
    for (let i = 0; i < 20; i++) {
      const look = randomAppearance();
      expect(look.shirt).toBeGreaterThanOrEqual(0);
      expect(look.shirt).toBeLessThan(APPEARANCE_SHIRTS.length);
      expect(look.pants).toBeLessThan(APPEARANCE_PANTS.length);
      expect(look.skin).toBeLessThan(APPEARANCE_SKINS.length);
      expect(look.hair).toBeLessThan(APPEARANCE_HAIRS.length);
    }
  });
  test('save/load round-trips, corrupt data falls back to defaults', () => {
    const fake = storage();
    expect(loadAppearance(fake)).toEqual(DEFAULT_APPEARANCE);
    const look = { shirt: 3, pants: 5, skin: 2, hair: 4 };
    saveAppearance(look, fake);
    expect(loadAppearance(fake)).toEqual(look);
    fake.store['bell-appearance'] = '{oops';
    expect(loadAppearance(fake)).toEqual(DEFAULT_APPEARANCE);
  });
});
