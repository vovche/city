import { describe, expect, test } from 'bun:test';
import {
  DEFAULT_DIAG,
  DIAG_KEY,
  DIAG_LABELS,
  DIAG_ORDER,
  anyDiagEnabled,
  loadDiagSettings,
  saveDiagSettings,
} from '../../src/ui/diag-settings';
import { createStreetLocator } from '../../src/drive/street-locator';
import { HOTKEYS } from '../../src/ui/hotkeys';

function memoryStorage() {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

describe('diagnostics settings', () => {
  test('defaults: only speed is on', () => {
    expect(loadDiagSettings(null, '')).toEqual({ ...DEFAULT_DIAG, speed: true });
    expect(DEFAULT_DIAG).toEqual({
      fps: false,
      speed: true,
      engine: false,
      extended: false,
      graphs: false,
      webgpu: false,
      locate: false,
    });
  });

  test('persists one JSON blob under bell.diag', () => {
    const storage = memoryStorage();
    saveDiagSettings(storage, {
      fps: true,
      speed: false,
      engine: true,
      extended: true,
      graphs: true,
      webgpu: true,
      locate: true,
    });
    const expected = {
      fps: true,
      speed: false,
      engine: true,
      extended: true,
      graphs: true,
      webgpu: true,
      locate: true,
    };
    expect(JSON.parse(storage.store.get(DIAG_KEY)!)).toEqual(expected);
    expect(loadDiagSettings(storage, '')).toEqual(expected);
  });

  test('corrupt or non-boolean storage falls back to defaults', () => {
    const storage = memoryStorage();
    storage.setItem(DIAG_KEY, '{not json');
    expect(loadDiagSettings(storage, '').speed).toBe(true);
    storage.setItem(DIAG_KEY, JSON.stringify({ fps: 'yes', speed: 0, extended: 1 }));
    const loaded = loadDiagSettings(storage, '');
    expect(loaded).toEqual({ ...DEFAULT_DIAG });
  });

  test('?fps=1 forces FPS on; frozen captures hide it even when forced', () => {
    const storage = memoryStorage();
    storage.setItem(DIAG_KEY, JSON.stringify({ fps: false, speed: true }));
    expect(loadDiagSettings(storage, '?fps=1').fps).toBe(true);
    expect(loadDiagSettings(storage, '?fps=1', true).fps).toBe(false);
  });

  test('locate switch has its complaint label and keeps the diag panel alive', () => {
    expect(DIAG_ORDER).toContain('locate');
    expect(DIAG_LABELS.locate).toBe('Мітка кадру (для скарг)');
    expect(anyDiagEnabled({ ...DEFAULT_DIAG, locate: true })).toBe(true);
    expect(anyDiagEnabled({ ...DEFAULT_DIAG })).toBe(false);
  });
});

describe('HUD hotkeys', () => {
  test('H hides/restores the whole HUD and settings help moved to ?', () => {
    expect(HOTKEYS.find(([keys]) => keys === 'H')?.[1]).toContain('інтерфейс');
    expect(HOTKEYS.some(([keys]) => keys.includes('?'))).toBe(true);
  });
});

describe('street locator', () => {
  test('finds the nearest named street and keeps it inside the forget radius', () => {
    const locator = createStreetLocator({
      streets: [
        [
          'вул. Київська',
          [
            [0, 0],
            [100, 0],
          ],
        ],
      ],
    });
    expect(locator.nearest(50, 10)).toBe('вул. Київська');
    expect(locator.nearest(50, 200)).toBeNull();
  });
});
