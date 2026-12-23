import { afterEach, expect, test } from 'bun:test';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { parseParams } from '../../src/app/params';
import { configureCitySky, getCitySkyState } from '../../src/render/city-sky';
import { createLighting } from '../../src/render/lighting';
import { applyCityTime, CITY_DUSK, CITY_FOLIAGE_LIGHT } from '../../src/render/okh-art/city-time';
import { installCityArt } from '../../src/render/okh-art/textures';
import { isWindowNight } from '../../src/render/window-plugin';

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('?time= selects the hour, day is the default', () => {
  expect(parseParams('').time).toBe('day');
  expect(parseParams('?time=dusk').time).toBe('dusk');
  expect(parseParams('?time=night').time).toBe('night');
});

function setup() {
  const scene = new Scene(new NullEngine());
  const lighting = createLighting(scene);
  const configure = (night = false) =>
    configureCitySky(scene, { graded: true, night, exposure: 1, contrast: 1 });
  return { scene, lighting, configure };
}

test('day leaves the scene untouched', () => {
  const { scene, lighting, configure } = setup();
  configure();
  const fog = scene.fogColor.clone();
  lighting.sun.intensity = 1.2;
  applyCityTime(scene, lighting, 'day');
  expect(lighting.sun.intensity).toBe(1.2);
  expect(scene.fogColor.equals(fog)).toBe(true);
  expect(isWindowNight(scene)).toBe(false);
});

test('dusk repaints the sky again after a quality change re-applied the day palette', () => {
  const { scene, lighting, configure } = setup();
  for (let round = 0; round < 2; round++) {
    configure();
    applyCityTime(scene, lighting, 'dusk');
    expect(getCitySkyState(scene)!.zenith).toEqual(CITY_DUSK.zenith);
    expect(scene.fogColor.r).toBeCloseTo(CITY_DUSK.hazeInput[0]);
    expect(isWindowNight(scene)).toBe(true);
    expect(lighting.sun.diffuse.r).toBeGreaterThan(lighting.sun.diffuse.b);
    expect(lighting.sun.direction.y).toBeLessThan(0);
  }
});

test('night dims the lights', () => {
  const { scene, lighting } = setup();
  applyCityTime(scene, lighting, 'night');
  expect(isWindowNight(scene)).toBe(true);
  expect(lighting.sun.intensity).toBe(0.15);
  scene.imageProcessingConfiguration.toneMappingEnabled = true;
  applyCityTime(scene, lighting, 'night');
  expect(lighting.sun.intensity).toBe(0.25);
});

test('evening dims PBR crowns, including ones that stream in later, and nothing else', async () => {
  const { scene, lighting } = setup();
  const early = new PBRMaterial('tree_foliage_birch', scene);
  const wall = new PBRMaterial('wall', scene);
  applyCityTime(scene, lighting, 'night');
  const late = new PBRMaterial('tree_sprig_warm', scene);
  await new Promise(resolve => setTimeout(resolve, 10));
  for (const crown of [early, late])
    expect(crown.directIntensity).toBe(CITY_FOLIAGE_LIGHT.night.direct);
  expect(wall.directIntensity).toBe(1);
});

test('an unanswered catalog request is abandoned instead of holding up the city', async () => {
  const engine = new NullEngine();
  engine.getRenderingCanvas = () => ({}) as HTMLCanvasElement;
  const scene = new Scene(engine);
  globalThis.fetch = ((_: unknown, init?: RequestInit) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    })) as unknown as typeof fetch;
  expect(await installCityArt(scene, 'low', 10)).toBeUndefined();
});
