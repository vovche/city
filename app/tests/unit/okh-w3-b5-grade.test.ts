import { describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { UnregisterAllMaterialPlugins } from '@babylonjs/core/Materials/materialPluginManager';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import {
  CITY_GRADE,
  applyClassicLook,
  citySkyState,
  hazeDensityAt,
  isCityGraded,
} from '../../src/render/classic-look';
import { CITY_SKY, getCitySkyState, toneMapDisplay } from '../../src/render/city-sky';
import { createLighting } from '../../src/render/lighting';
import { createQualityControl } from '../../src/render/quality';
import type { LoadedWorld } from '../../src/render/world';

function build(exporter: string) {
  UnregisterAllMaterialPlugins();
  const scene = new Scene(new NullEngine());
  const camera = new FreeCamera('cam', new Vector3(0, 2, 0), scene);
  scene.activeCamera = camera;
  scene.fogMode = Scene.FOGMODE_LINEAR;
  const mesh = new Mesh('m', scene);
  mesh.material = new PBRMaterial('p', scene);
  const world = {
    reconfigure: (change: () => void) => change(),
    json: { source: { exporter } } as unknown as LoadedWorld['json'],
  };
  applyClassicLook(scene, world);
  return { scene, camera, world };
}

describe('city grade (OKH-W3-B5)', () => {
  test('a world that is not the city keeps the plain look: no tone mapping, linear fog, no sky', () => {
    const { scene } = build('fixture@1');
    const ipc = scene.imageProcessingConfiguration;
    expect(ipc.isEnabled).toBe(false);
    expect(ipc.toneMappingEnabled).toBe(false);
    expect(scene.fogMode).toBe(Scene.FOGMODE_LINEAR);
    expect(scene.getMeshByName('city-sky')).toBeNull();
    expect(isCityGraded(scene)).toBe(false);
    // lighting and quality changes must not turn the grade on for it
    const lighting = createLighting(scene);
    lighting.setNight(true);
    const g = globalThis as { window?: unknown };
    g.window = { devicePixelRatio: 1 };
    try {
      createQualityControl(scene.getEngine() as never, scene, lighting, () => null, 'high').set(
        'high',
      );
    } finally {
      delete g.window;
    }
    expect(ipc.isEnabled).toBe(false);
    expect(scene.fogMode).toBe(Scene.FOGMODE_LINEAR);
  });

  test('okhtyrka: ACES grade, EXP2 haze, cloud sky dome with the fog-matched horizon', () => {
    const { scene } = build('osm-okhtyrka@0.1');
    const ipc = scene.imageProcessingConfiguration;
    expect(isCityGraded(scene)).toBe(true);
    expect(ipc.isEnabled).toBe(true);
    expect(ipc.toneMappingEnabled).toBe(true);
    expect(ipc.toneMappingType).toBe(ImageProcessingConfiguration.TONEMAPPING_ACES);
    expect(ipc.exposure).toBe(CITY_GRADE.exposure);
    expect(scene.fogMode).toBe(Scene.FOGMODE_EXP2);
    expect(scene.getMeshByName('city-sky')).toBeNull();
    scene.onBeforeRenderObservable.notifyObservers(scene);
    const sky = scene.getMeshByName('city-sky');
    expect(sky?.isEnabled()).toBe(true);
    const state = citySkyState(scene);
    expect(state?.graded).toBe(true);
    // Horizon = tone-mapped fog colour, and the clear colour is the same display value.
    const expectedHorizon = toneMapDisplay(
      CITY_GRADE.hazeColor,
      CITY_GRADE.exposure,
      CITY_GRADE.contrast,
    );
    expect(state?.horizon).toEqual(expectedHorizon);
    expect(scene.clearColor.r).toBeCloseTo(expectedHorizon[0], 6);
    expect(scene.clearColor.g).toBeCloseTo(expectedHorizon[1], 6);
    expect(scene.clearColor.b).toBeCloseTo(expectedHorizon[2], 6);
    // Not the old near-white sheet (222, 229, 224): a blue-grey summer haze.
    expect(scene.clearColor.r).toBeLessThan(0.78);
    expect(scene.clearColor.b).toBeGreaterThan(scene.clearColor.r);
    expect(scene.fogColor.r).toBeCloseTo(CITY_GRADE.hazeColor[0], 6);
    expect(scene.fogColor.g).toBeCloseTo(CITY_GRADE.hazeColor[1], 6);
    expect(scene.fogColor.b).toBeCloseTo(CITY_GRADE.hazeColor[2], 6);
  });

  test('EXP2 haze thins with camera height and follows the camera each frame', () => {
    const { scene, camera } = build('osm-okhtyrka@0.1');
    const base = CITY_GRADE.fogRangeK / 3000;
    expect(hazeDensityAt(0, 3000)).toBeCloseTo(base, 12);
    expect(hazeDensityAt(480, 3000)).toBeLessThan(hazeDensityAt(2, 3000));
    expect(hazeDensityAt(1e6, 3000)).toBeCloseTo(base * CITY_GRADE.minHazeFactor, 12);
    scene.fogEnd = 3000;
    camera.position.y = 480;
    camera.getViewMatrix(true);
    scene.onBeforeRenderObservable.notifyObservers(scene);
    expect(scene.fogDensity).toBeCloseTo(hazeDensityAt(480, 3000), 12);
  });

  test('night lowers exposure so windows are not burnt, day restores it', () => {
    const { scene } = build('osm-okhtyrka@0.1');
    scene.onBeforeRenderObservable.notifyObservers(scene);
    const lighting = createLighting(scene);
    const ipc = scene.imageProcessingConfiguration;
    lighting.setNight(true);
    expect(ipc.exposure).toBe(CITY_GRADE.nightExposure);
    expect(CITY_GRADE.nightExposure).toBeLessThan(1);
    expect(scene.clearColor.b).toBeLessThan(0.2);
    const nightState = getCitySkyState(scene)!;
    expect(nightState.night).toBe(true);
    expect(scene.clearColor.r).toBeCloseTo(nightState.horizon[0], 6);
    lighting.setNight(false);
    expect(ipc.exposure).toBe(CITY_GRADE.exposure);
    expect(scene.clearColor.g).toBeGreaterThan(0.6);
    const dayState = getCitySkyState(scene)!;
    expect(scene.clearColor.g).toBeCloseTo(dayState.horizon[1], 6);
  });

  test('quality low drops the grade but keeps the cloud sky and a matched linear horizon', () => {
    const { scene, world } = build('osm-okhtyrka@0.1');
    const lighting = createLighting(scene);
    const quality = createQualityControl(
      scene.getEngine() as never,
      scene,
      lighting,
      () => ({ ...world, staticMeshes: [] }) as unknown as LoadedWorld,
      'medium',
    );
    scene.onBeforeRenderObservable.notifyObservers(scene);
    // quality.ts reads window.devicePixelRatio; the stub lives only for these calls
    const g = globalThis as { window?: unknown };
    g.window = { devicePixelRatio: 1 };
    try {
      quality.set('low');
      expect(isCityGraded(scene)).toBe(false);
      expect(scene.imageProcessingConfiguration.toneMappingEnabled).toBe(false);
      expect(scene.fogMode).toBe(Scene.FOGMODE_LINEAR);
      // The sky dome (and its procedural clouds) stays on; clouds are not a grade feature.
      expect(scene.getMeshByName('city-sky')?.isEnabled()).toBe(true);
      const lowState = getCitySkyState(scene)!;
      expect(lowState.graded).toBe(false);
      expect(lowState.horizon).toEqual(CITY_SKY.day.hazeInput);
      expect(scene.fogColor.r).toBeCloseTo(CITY_SKY.day.hazeInput[0], 6);
      expect(scene.clearColor.g).toBeCloseTo(CITY_SKY.day.hazeInput[1], 6);
      quality.set('medium');
      expect(isCityGraded(scene)).toBe(true);
      expect(scene.fogMode).toBe(Scene.FOGMODE_EXP2);
    } finally {
      delete g.window;
    }
  });
});
