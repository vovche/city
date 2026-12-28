import { describe, expect, test } from 'bun:test';
import { HOTKEYS } from '../../src/ui/hotkeys';
import { flyKeyboardHintVisible } from '../../src/ui/hud';
import {
  readMinimalPreference,
  resolveMinimalSetting,
  writeMinimalPreference,
} from '../../src/ui/minimal-setting';

test('the cheat sheet documents every bound key', () => {
  const text = HOTKEYS.map(([keys]) => keys).join(' ');
  for (const key of ['W A S D', 'Shift', 'G', 'M', 'V', 'F11', 'H']) expect(text).toContain(key);
});

describe('fly keyboard hint', () => {
  test('a hidden pad implies the keys only with a fine pointer', () => {
    // Desktop: no pad, fine pointer -> the WASD line is true guidance.
    expect(
      flyKeyboardHintVisible({ flyActive: true, touchPadVisible: false, finePointer: true }),
    ).toBe(true);
    // Phone with touch=off: pad hidden, no keyboard -> the line would lie.
    expect(
      flyKeyboardHintVisible({ flyActive: true, touchPadVisible: false, finePointer: false }),
    ).toBe(false);
    // Pad on screen: its own fly buttons and hint cover touch flight.
    expect(
      flyKeyboardHintVisible({ flyActive: true, touchPadVisible: true, finePointer: true }),
    ).toBe(false);
    expect(
      flyKeyboardHintVisible({ flyActive: false, touchPadVisible: false, finePointer: true }),
    ).toBe(false);
  });
});

describe('HUD minimal mode', () => {
  test('resolveMinimalSetting respects url param > storage > mobile default', () => {
    // 1. Explicit url param overrides everything
    expect(resolveMinimalSetting(true, false, false)).toBe(true);
    expect(resolveMinimalSetting(false, true, true)).toBe(false);

    // 2. Storage preference wins if no url param
    expect(resolveMinimalSetting(null, true, false)).toBe(true);
    expect(resolveMinimalSetting(null, false, true)).toBe(false);

    // 3. Defaults: phone/mobile is minimal true, desktop is minimal false
    expect(resolveMinimalSetting(null, null, true)).toBe(true);
    expect(resolveMinimalSetting(null, null, false)).toBe(false);
  });

  test('reads and writes minimal preference in storage', () => {
    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, val: string) => store.set(key, val),
      removeItem: (key: string) => store.delete(key),
      clear: () => store.clear(),
      key: () => null,
      length: 0,
    } as Storage;

    expect(readMinimalPreference(mockStorage)).toBeNull();
    writeMinimalPreference(true, mockStorage);
    expect(readMinimalPreference(mockStorage)).toBe(true);
    writeMinimalPreference(false, mockStorage);
    expect(readMinimalPreference(mockStorage)).toBe(false);
  });

  test('the HUD can start and switch modes when the localStorage getter is blocked', () => {
    const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    let attempts = 0;
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        attempts++;
        throw new DOMException('Storage is disabled', 'SecurityError');
      },
    });
    try {
      expect(readMinimalPreference()).toBeNull();
      writeMinimalPreference(true);
      expect(attempts).toBe(2);

      expect(readMinimalPreference(null)).toBeNull();
      writeMinimalPreference(false, null);
      expect(attempts).toBe(2);
    } finally {
      if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
      else Reflect.deleteProperty(globalThis, 'localStorage');
    }
  });
});
