import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Scene } from '@babylonjs/core/scene';
import { describe, expect, test } from 'bun:test';
import { UNIT } from '../../src/render/city/texture-units';
import { babylonUnit } from '../../src/render/light/babylon-light';
import { lightClassOf } from '../../src/render/light/babylon-light-kinds';
import { PageLightPlugin } from '../../src/render/light/babylon-light-plugin';
import { PEOPLE_FRAGMENT, PEOPLE_VERTEX } from '../../src/render/light/babylon-light-shades-glsl';
import { groundShades, hasPageLight, setPageLight } from '../../src/render/light/page-light-state';

describe('what Babylon still draws on pages', () => {
  test('trees and sky keep their own light', () => {
    for (const name of ['tree_bark_birch', 'city-sky-mat', 'horizon'])
      expect(lightClassOf(name).kind).toBe('none');
  });

  test('lamps glow, smoke is lit from all sides, the rest is solid', () => {
    expect(lightClassOf('dynamic/crossing-lamp').kind).toBe('glow');
    expect(lightClassOf('drift/smoke').kind).toBe('dust');
    expect(lightClassOf('crash/chips').kind).toBe('dust');
    for (const name of ['cars/plain', 'ped-crowd', 'dynamic/train', 'people-shoes', ''])
      expect(lightClassOf(name).kind).toBe('solid');
  });

  test('shared maps stay clear of the units Babylon counts up from', () => {
    const units = (Object.keys(UNIT) as (keyof typeof UNIT)[])
      .filter(name => ['uLightMap', 'uSunMap', 'uSkyMap', 'uLampMap'].includes(name))
      .map(babylonUnit);
    expect(new Set(units).size).toBe(4);
    for (const unit of units) {
      expect(unit).toBeGreaterThan(8);
      expect(unit).toBeLessThan(16);
    }
  });

  test('the light of Babylon leaves the shader, the light of the town comes in', () => {
    const scene = new Scene(new NullEngine());
    const binder = { lean: true, connect() {} };
    for (const material of [new StandardMaterial('car', scene), new PBRMaterial('coat', scene)]) {
      const plugin = new PageLightPlugin(material, binder);
      const defines: Record<string, unknown> = {
        LIGHT0: true,
        SHADOWCSM0: true,
        HEMILIGHT1: true,
        FOG: true,
        IMAGEPROCESSING: true,
        VERTEXCOLOR: true,
        BELL_CAR_PAINT: true,
      };
      plugin.prepareDefines(defines);
      expect(defines).toMatchObject({
        LIGHT0: false,
        SHADOWCSM0: false,
        HEMILIGHT1: false,
        FOG: false,
        IMAGEPROCESSING: false,
        VERTEXCOLOR: true,
        BELL_CAR_PAINT: true,
        BELL_PAGE_LIGHT: true,
        SUN_MAP: true,
        LEAN: true,
      });
      expect(plugin.getCustomCode('vertex')).toBeNull();
    }
  });

  test('scenes outside of the pages know nothing of it', () => {
    const scene = new Scene(new NullEngine());
    expect(hasPageLight(scene)).toBe(false);
    expect(groundShades(scene)).toBeNull();
    setPageLight(scene, { shades: null });
    expect(hasPageLight(scene)).toBe(true);
    setPageLight(scene, null);
    expect(hasPageLight(scene)).toBe(false);
  });

  test('shades of people pass their joints from one shader to the other', () => {
    const joints = (text: string, way: string): string[] =>
      [...text.matchAll(new RegExp(`${way} highp vec4 (vJoint\\d)`, 'g'))].map(match => match[1]!);
    expect(joints(PEOPLE_VERTEX, 'out').length).toBeGreaterThan(3);
    expect(joints(PEOPLE_FRAGMENT, 'in')).toEqual(joints(PEOPLE_VERTEX, 'out'));
  });
});
