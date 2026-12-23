import { describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { UnregisterAllMaterialPlugins } from '@babylonjs/core/Materials/materialPluginManager';
import { Scene } from '@babylonjs/core/scene';
import { FacadePlugin } from '../../src/render/facade-plugin';
import {
  MAX_ERROR_REASON_CHARS,
  disableBellPlugins,
  firstShaderErrorLine,
  getShaderErrors,
  installShaderGuard,
} from '../../src/render/shader-guard';

describe('shader guard error cleanup', () => {
  test('strips the ERROR: 0: driver noise and skips stack lines', () => {
    const raw = [
      '    at Object._processCompilationErrors (effect.js:12:3)',
      "ERROR: 0:812: 'this_is_not_glsl' : syntax error",
      'ERROR: 0:813: second line ignored',
    ].join('\n');
    expect(firstShaderErrorLine(raw)).toBe("'this_is_not_glsl' : syntax error");
    expect(firstShaderErrorLine('WARNING: 0:3: unused variable')).toBe('unused variable');
    expect(
      firstShaderErrorLine(
        "Error: FRAGMENT SHADER ERROR: 0:610: 'this_is_not_glsl' : undeclared identifier\nat x",
      ),
    ).toBe("'this_is_not_glsl' : undeclared identifier");
    expect(firstShaderErrorLine('plain failure')).toBe('plain failure');
    expect(firstShaderErrorLine('')).toBe('помилка шейдера');
  });

  test('caps the reason at 120 characters', () => {
    const reason = firstShaderErrorLine(`ERROR: 0:1: ${'x'.repeat(400)}`);
    expect(reason.length).toBeLessThanOrEqual(MAX_ERROR_REASON_CHARS);
    expect(reason.endsWith('…')).toBe(true);
  });
});

describe('shader guard recording', () => {
  test('dedups by material name and logs once per material', () => {
    UnregisterAllMaterialPlugins();
    const logs: unknown[][] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => logs.push(args);
    try {
      const scene = new Scene(new NullEngine());
      const material = new StandardMaterial('panel_gray_tex', scene);
      const guard = installShaderGuard(scene);
      material.onError?.(null as never, "ERROR: 0:10: 'oops' : syntax error");
      material.onError?.(null as never, "ERROR: 0:11: 'oops' : syntax error");
      expect(guard.getErrors()).toEqual([
        { material: 'panel_gray_tex', reason: "'oops' : syntax error", count: 2, failed: true },
      ]);
      expect(getShaderErrors()).toBe(guard.getErrors());
      expect(logs).toHaveLength(1);
      guard.dispose();
      expect(getShaderErrors()).toEqual([]);
      scene.dispose();
    } finally {
      console.error = original;
    }
  });

  test('hooks future materials through the scene observable', async () => {
    UnregisterAllMaterialPlugins();
    const original = console.error;
    console.error = () => {};
    try {
      const scene = new Scene(new NullEngine());
      const guard = installShaderGuard(scene);
      const material = new StandardMaterial('late_material', scene);
      // Scene.addMaterial defers the observable notification by one timer turn.
      await new Promise(resolve => setTimeout(resolve, 10));
      material.onError?.(null as never, 'ERROR: 0:4: cannot compile');
      expect(guard.getErrors().map(entry => entry.material)).toEqual(['late_material']);
      guard.dispose();
      scene.dispose();
    } finally {
      console.error = original;
    }
  });
});

describe('shader guard sweep before a render', () => {
  const hooked = (material: StandardMaterial): boolean => material.onError !== null;

  test('hooks a material that a removal moved into the middle of the list', () => {
    UnregisterAllMaterialPlugins();
    const scene = new Scene(new NullEngine());
    const [a, b, c] = ['a', 'b', 'c'].map(name => new StandardMaterial(name, scene));
    const guard = installShaderGuard(scene);
    const before = [a!.onError, b!.onError, c!.onError];
    const d = new StandardMaterial('d', scene);
    a!.dispose();
    // Same length and same last material as when the guard was installed.
    expect(scene.materials).toEqual([d, b!, c!]);
    expect(hooked(d)).toBe(false);
    scene.onBeforeRenderObservable.notifyObservers(scene);
    expect(hooked(d)).toBe(true);
    // Nobody is wrapped twice.
    expect([b!.onError, c!.onError]).toEqual(before.slice(1));
    const e = new StandardMaterial('e', scene);
    scene.onBeforeRenderObservable.notifyObservers(scene);
    expect(hooked(e)).toBe(true);
    guard.dispose();
    const late = new StandardMaterial('late', scene);
    scene.onBeforeRenderObservable.notifyObservers(scene);
    expect(hooked(late)).toBe(false);
    scene.dispose();
  });
});

describe('shader guard fallback', () => {
  test('first failure disables Bell plugins and marks fallback; a plain failure stops the loop', () => {
    UnregisterAllMaterialPlugins();
    const original = console.error;
    console.error = () => {};
    try {
      const scene = new Scene(new NullEngine());
      const material = new StandardMaterial('house_facade_tex', scene);
      new FacadePlugin(material);
      const guard = installShaderGuard(scene);
      expect(material.pluginManager?.getPlugin('BellFacade')).toBeDefined();
      material.onError?.(null as never, "ERROR: 0:20: 'bad_facade' : syntax error");
      expect(material.pluginManager?.getPlugin('BellFacade')).toBeFalsy();
      const first = guard.getErrors()[0]!;
      expect(first.fallback).toBe(true);
      expect(first.failed).toBeUndefined();
      // A repeated report of the same plugin failure does not declare the plain material dead.
      material.onError?.(null as never, "ERROR: 0:20: 'bad_facade' : syntax error");
      expect(guard.getErrors()[0]!.failed).toBeUndefined();
      // A different failure after the fallback belongs to the plain material: stop, no second try.
      material.onError?.(null as never, "ERROR: 0:30: 'plain_bad' : syntax error");
      expect(guard.getErrors()[0]!.failed).toBe(true);
      expect(guard.getErrors()[0]!.count).toBe(3);
      guard.dispose();
      scene.dispose();
    } finally {
      console.error = original;
    }
  });

  test('disableBellPlugins returns false when no Bell plugin is attached', () => {
    UnregisterAllMaterialPlugins();
    const scene = new Scene(new NullEngine());
    const material = new StandardMaterial('plain', scene);
    expect(disableBellPlugins(material)).toBe(false);
    scene.dispose();
  });
});
