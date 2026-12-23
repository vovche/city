import { describe, expect, it } from 'bun:test';
import {
  assertDevOnly,
  attachInspectorToDebug,
  hideInspector,
  isDevEnvironment,
  isInspectorRequested,
  isInspectorVisible,
  showInspector,
  startInspectable,
  toggleInspector,
} from '../../src/debug/inspector';
import type { BellDebug } from '../../src/debug/bell-debug';

describe('Babylon Inspector V2 runtime module', () => {
  it('detects dev environment correctly', () => {
    // Under test runner, process.env.NODE_ENV is typically 'test' or dev
    expect(isDevEnvironment()).toBe(true);
  });

  it('assertDevOnly passes in development and throws in simulated production', () => {
    expect(() => assertDevOnly('Inspector')).not.toThrow();

    const originalNodeEnv = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = 'production';
      // In a strict production environment without import.meta.env.DEV override, assertDevOnly must throw
      if (typeof import.meta.env === 'undefined' || !import.meta.env.DEV) {
        expect(() => assertDevOnly('Inspector')).toThrow('dev-only');
      }
    } finally {
      process.env.NODE_ENV = originalNodeEnv;
    }
  });

  it('isInspectorRequested checks URL search params correctly', () => {
    expect(isInspectorRequested('?inspector=1')).toBe(true);
    expect(isInspectorRequested('?inspector=v2')).toBe(true);
    expect(isInspectorRequested('?inspector=true')).toBe(true);
    expect(isInspectorRequested('?inspector=0')).toBe(false);
    expect(isInspectorRequested('?other=1')).toBe(false);
    expect(isInspectorRequested('')).toBe(false);
  });

  it('manages inspector visibility state', async () => {
    expect(isInspectorVisible()).toBe(false);

    // Mock scene with debugLayer
    let debugLayerVisible = false;
    const mockScene = {
      debugLayer: {
        show: async () => {
          debugLayerVisible = true;
        },
        hide: () => {
          debugLayerVisible = false;
        },
        isVisible: () => debugLayerVisible,
      },
    } as unknown as Parameters<typeof showInspector>[0];

    await showInspector(mockScene);
    expect(isInspectorVisible()).toBe(true);

    await hideInspector(mockScene);
    expect(isInspectorVisible()).toBe(false);

    const toggledOn = await toggleInspector(mockScene);
    expect(toggledOn).toBe(true);
    expect(isInspectorVisible()).toBe(true);

    const toggledOff = await toggleInspector(mockScene);
    expect(toggledOff).toBe(false);
    expect(isInspectorVisible()).toBe(false);
  });

  it('startInspectable creates and disposes headless token', async () => {
    const mockScene = {} as Parameters<typeof startInspectable>[0];
    const token = await startInspectable(mockScene);
    expect(token).not.toBeNull();
    expect(typeof token?.dispose).toBe('function');
    token?.dispose();
  });

  it('attachInspectorToDebug binds inspector API onto bellDebug', () => {
    const mockDebug = {} as BellDebug;
    const mockScene = {} as Parameters<typeof attachInspectorToDebug>[1];

    const inspector = attachInspectorToDebug(mockDebug, mockScene);
    expect(inspector).toBeDefined();
    expect(typeof inspector.show).toBe('function');
    expect(typeof inspector.hide).toBe('function');
    expect(typeof inspector.toggle).toBe('function');
    expect(typeof inspector.isVisible).toBe('function');
    expect(typeof inspector.startInspectable).toBe('function');

    expect((mockDebug as unknown as { inspector: unknown }).inspector).toBe(inspector);
  });
});
