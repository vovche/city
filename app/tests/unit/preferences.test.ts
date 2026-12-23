import { expect, test } from 'bun:test';
import { parseParams } from '../../src/app/params';
import {
  DEFAULT_PREFERENCES,
  loadPreferences,
  PREFERENCES_KEY,
  savePreferences,
} from '../../src/ui/preferences';

function storageWith(text: string | null) {
  let value = text;
  return { getItem: () => value, setItem: (_: string, next: string) => void (value = next) };
}

test('choices survive a visit; junk falls back to the defaults', () => {
  const storage = storageWith(null);
  expect(loadPreferences(storage)).toEqual({ ...DEFAULT_PREFERENCES });
  const chosen = { ...DEFAULT_PREFERENCES, quality: 'high', time: 'night', radio: false } as const;
  savePreferences(storage, chosen);
  expect(loadPreferences(storage)).toEqual(chosen);
  const junk = { quality: 'ultra', time: 3, camera: 'side', radio: 'no', mouseSpeed: 'x' };
  expect(loadPreferences(storageWith(JSON.stringify(junk)))).toEqual({ ...DEFAULT_PREFERENCES });
  expect(loadPreferences(storageWith('{broken'))).toEqual({ ...DEFAULT_PREFERENCES });
  expect(loadPreferences(storageWith('{"mouseSpeed":99}')).mouseSpeed).toBe(2.5);
  expect(PREFERENCES_KEY).toBe('bell.preferences');
});

test('saved choices start the game and the address wins over them', () => {
  const saved = { quality: 'low', time: 'night', camera: 'orbit' } as const;
  expect(parseParams('', '/drive', saved)).toMatchObject(saved);
  expect(parseParams('?quality=high&time=day&camera=third', '/drive', saved)).toMatchObject({
    quality: 'high',
    time: 'day',
    camera: 'third',
  });
});
