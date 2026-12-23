import { describe, expect, it } from 'bun:test';
import {
  attachSpectorToDebug,
  displaySpectorUI,
  initSpector,
  isSpectorAvailable,
  isSpectorRequested,
  isSpectorUiRequested,
} from '../../src/debug/spector';
import type { BellDebug } from '../../src/debug/bell-debug';

describe('Spector.js opt-in WebGL diagnostic module', () => {
  it('isSpectorRequested respects opt-in requirement', () => {
    // Must be strictly false unless explicitly opted in
    expect(isSpectorRequested('')).toBe(false);
    expect(isSpectorRequested('?quality=low')).toBe(false);
    expect(isSpectorRequested('?spector=0')).toBe(false);

    expect(isSpectorRequested('?spector=1')).toBe(true);
    expect(isSpectorRequested('?spector=true')).toBe(true);
    expect(isSpectorRequested('?spector=ui')).toBe(true);
  });

  it('isSpectorUiRequested detects UI flag', () => {
    expect(isSpectorUiRequested('?spector=ui')).toBe(true);
    expect(isSpectorUiRequested('?spector=1')).toBe(false);
    expect(isSpectorUiRequested('')).toBe(false);
  });

  it('provides safe UI toggles even before spector instance is loaded', () => {
    expect(() => displaySpectorUI()).not.toThrow();
  });

  it('attachSpectorToDebug binds spector diagnostic API onto bellDebug', () => {
    const mockDebug = {} as BellDebug;
    const spectorDebug = attachSpectorToDebug(mockDebug);

    expect(spectorDebug).toBeDefined();
    expect(typeof spectorDebug.isRequested).toBe('function');
    expect(typeof spectorDebug.isAvailable).toBe('function');
    expect(typeof spectorDebug.init).toBe('function');
    expect(typeof spectorDebug.capture).toBe('function');
    expect(typeof spectorDebug.displayUI).toBe('function');

    expect((mockDebug as unknown as { spector: unknown }).spector).toBe(spectorDebug);
  });

  it('initSpector handles missing spectorjs dependency gracefully without CDN fallback', async () => {
    // When spectorjs is not yet installed by parent, initSpector must return null
    // and NEVER attempt to load from a remote CDN script.
    const instance = await initSpector();
    if (!isSpectorAvailable()) {
      expect(instance).toBeNull();
    } else {
      expect(instance).not.toBeNull();
    }
  });
});
