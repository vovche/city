import { afterEach, describe, expect, test } from 'bun:test';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Effect } from '@babylonjs/core/Materials/effect';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { WATER_MASK_ALPHA, createZpPostProcess } from '../../src/render/zp-postprocess';
import type { ZpPostProcess } from '../../src/render/zp-postprocess';

const cleanup: Array<() => void> = [];

afterEach(() => {
  while (cleanup.length > 0) cleanup.pop()!();
});

function setup(quality?: 'low' | 'medium' | 'high') {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const camera = new FreeCamera('cam-a', new Vector3(0, 2, 0), scene);
  const other = new FreeCamera('cam-b', new Vector3(10, 2, 0), scene);
  scene.activeCamera = camera;
  let pp: ZpPostProcess | null = null;
  cleanup.push(() => {
    pp?.dispose();
    scene.dispose();
    engine.dispose();
  });
  pp = createZpPostProcess(scene, camera, quality);
  return { scene, engine, camera, other, pp };
}

describe('zp post-process shader', () => {
  test('is registered with depth reconstruction and water mirror hooks', () => {
    const shader = Effect.ShadersStore['zpPostFragmentShader'] ?? '';
    expect(shader).toContain('invProjection');
    expect(shader).toContain('depthSampler');
    expect(shader).toContain('waterMirror');
    expect(shader).toContain('gl_FragColor = vec4');
    expect(shader).toContain('eyeWorld');
    expect(shader).toContain('viewMat');
  });

  test('shares the water mask alpha constant', () => {
    expect(WATER_MASK_ALPHA).toBe(0.25);
  });
});

describe('zp post-process lifecycle', () => {
  test('low pays no post-process cost while medium and high are active', () => {
    const { pp } = setup('low');
    expect(pp.isEnabled()).toBe(false);
    pp.setQuality('medium');
    expect(pp.isEnabled()).toBe(true);
    pp.setQuality('high');
    expect(pp.isEnabled()).toBe(true);
    pp.setQuality('medium');
    expect(pp.isEnabled()).toBe(true);
    pp.setQuality('low');
    expect(pp.isEnabled()).toBe(false);
  });

  test('defaults to medium when no quality is passed', () => {
    const { pp } = setup();
    expect(pp.isEnabled()).toBe(true);
    pp.setQuality('low');
    expect(pp.isEnabled()).toBe(false);
  });

  test('attaches, switches and detaches cameras cleanly', () => {
    const { pp, camera, other } = setup('medium');
    expect(pp.isEnabled()).toBe(true);
    expect(() => pp.attachCamera(other)).not.toThrow();
    expect(pp.isEnabled()).toBe(true);
    pp.setQuality('high');
    expect(pp.isEnabled()).toBe(true);
    expect(() => pp.attachCamera(null)).not.toThrow();
    expect(pp.isEnabled()).toBe(false);
    expect(() => pp.attachCamera(camera)).not.toThrow();
    expect(pp.isEnabled()).toBe(true);
  });

  test('night and water SSR toggles do not recreate or throw', () => {
    const { pp, camera, other } = setup('high');
    expect(() => {
      pp.setNight(true);
      pp.setWaterSsrEnabled(false);
      pp.setNight(false);
      pp.setWaterSsrEnabled(true);
      pp.attachCamera(other);
      pp.attachCamera(camera);
    }).not.toThrow();
    expect(pp.isEnabled()).toBe(true);
  });

  test('dispose releases the pass and is idempotent', () => {
    const { pp } = setup('medium');
    expect(pp.isEnabled()).toBe(true);
    expect(() => pp.dispose()).not.toThrow();
    expect(pp.isEnabled()).toBe(false);
    expect(() => {
      pp.dispose();
      pp.setQuality('high');
      pp.attachCamera(null);
    }).not.toThrow();
    expect(pp.isEnabled()).toBe(false);
  });
});
