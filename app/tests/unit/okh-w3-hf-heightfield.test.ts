import { afterEach, describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { UnregisterAllMaterialPlugins } from '@babylonjs/core/Materials/materialPluginManager';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { getHeightfieldState, parseHeightfieldMeta } from '../../src/render/city-heightfield';
import type { CityHeightfield } from '../../src/render/city-heightfield';
import { applyClassicLook } from '../../src/render/classic-look';
import {
  enableHeightfield,
  HEIGHTFIELD_DEFINE,
  HEIGHTFIELD_GROUND_DEFINE,
  HEIGHTFIELD_PLUGIN_NAME,
  HeightfieldPlugin,
  setupCityHeightfield,
} from '../../src/render/heightfield-plugin';
import type { LoadedWorld } from '../../src/render/world';

const SIZE = 8;
const META = {
  format: 1,
  image: 'heightfield.png',
  size: SIZE,
  x0: -4600,
  z0: -4600,
  width: 9200,
  depth: 9200,
  heightScale: 0.25,
  groundMin: 60,
  groundRange: 50,
};

function map(): CityHeightfield {
  const parsed = parseHeightfieldMeta(META)!;
  const rgba = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) {
    rgba[i * 4] = i === 20 ? 48 : 0; // one 12 m building
    rgba[i * 4 + 1] = 100;
    rgba[i * 4 + 3] = 255;
  }
  return { meta: parsed, rgba };
}

const sun = { direction: new Vector3(-10, -20, -8).normalize(), intensity: 0.9 };

function definesOf(material: StandardMaterial): Record<string, unknown> | undefined {
  const plugin = material.pluginManager?.getPlugin(HEIGHTFIELD_PLUGIN_NAME) as
    HeightfieldPlugin | undefined;
  if (!plugin) return undefined;
  const defines: Record<string, unknown> = {};
  plugin.prepareDefines(defines);
  return defines;
}

function defineOf(material: StandardMaterial): boolean | undefined {
  const defines = definesOf(material);
  return defines === undefined ? undefined : defines[HEIGHTFIELD_DEFINE] === true;
}

function groundDefineOf(material: StandardMaterial): boolean | undefined {
  const defines = definesOf(material);
  return defines === undefined ? undefined : defines[HEIGHTFIELD_GROUND_DEFINE] === true;
}

afterEach(() => UnregisterAllMaterialPlugins());

describe('city heightfield look (OKH-W3-HF)', () => {
  test('with a map: define on for city surfaces, off for sky/transparent; material count unchanged', () => {
    UnregisterAllMaterialPlugins();
    const scene = new Scene(new NullEngine());
    enableHeightfield(scene, map(), sun);
    const names = ['road_minor', 'kit_atlas', 'terrain', 'sky_dome', 'water', 'roof_red'];
    const standards = names.map(name => new StandardMaterial(name, scene));
    const glass = new StandardMaterial('shop', scene);
    glass.alpha = 0.4;
    const before = scene.materials.length;
    expect(standards.map(defineOf)).toEqual([true, true, true, false, false, true]);
    // Ground-family gating: only flat ground reads the baked wet band and sky visibility.
    expect(standards.slice(0, 6).map(groundDefineOf)).toEqual([
      true,
      false,
      true,
      false,
      false,
      false,
    ]);
    expect(defineOf(glass)).toBe(false);
    expect(groundDefineOf(glass)).toBe(false);
    expect(scene.materials.length).toBe(before);
    scene.dispose();
  });

  test('without a map: no plugin, the define is never set', () => {
    UnregisterAllMaterialPlugins();
    const scene = new Scene(new NullEngine());
    const material = new StandardMaterial('road_minor', scene);
    expect(getHeightfieldState(scene)).toBeUndefined();
    expect(defineOf(material)).toBeUndefined();
    scene.dispose();
  });

  test('a package without heightfield.json leaves the look off', async () => {
    UnregisterAllMaterialPlugins();
    const scene = new Scene(new NullEngine());
    const original = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response('missing', { status: 404 })) as unknown as typeof fetch;
    try {
      expect(await setupCityHeightfield(scene, sun, '/okhtyrka/heightfield.json')).toBe(false);
    } finally {
      globalThis.fetch = original;
    }
    expect(defineOf(new StandardMaterial('road_minor', scene))).toBeUndefined();
    scene.dispose();
  });

  test('classic materials work without downloading an unusable height image', async () => {
    UnregisterAllMaterialPlugins();
    const scene = new Scene(new NullEngine());
    const original = globalThis.fetch;
    const canvas = Object.getOwnPropertyDescriptor(globalThis, 'OffscreenCanvas');
    const bitmap = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap');
    const files: string[] = [];
    globalThis.fetch = (async (url: string) => {
      files.push(url);
      return Response.json(META);
    }) as unknown as typeof fetch;
    try {
      Reflect.deleteProperty(globalThis, 'OffscreenCanvas');
      Object.defineProperty(globalThis, 'createImageBitmap', {
        configurable: true,
        value: () => {},
      });
      expect(await setupCityHeightfield(scene, sun, '/okhtyrka/heightfield.json')).toBe(false);
      expect(files).toEqual(['/okhtyrka/heightfield.json']);
      expect(defineOf(new StandardMaterial('road_minor', scene))).toBeUndefined();
    } finally {
      globalThis.fetch = original;
      if (canvas) Object.defineProperty(globalThis, 'OffscreenCanvas', canvas);
      if (bitmap) Object.defineProperty(globalThis, 'createImageBitmap', bitmap);
      else Reflect.deleteProperty(globalThis, 'createImageBitmap');
      scene.dispose();
    }
  });

  test('the classic conversion of the city materials picks the look up, no extra materials', () => {
    UnregisterAllMaterialPlugins();
    const scene = new Scene(new NullEngine());
    enableHeightfield(scene, map(), sun);
    for (const name of ['kit_atlas', 'road_minor']) {
      new Mesh(name, scene).material = new PBRMaterial(name, scene);
    }
    const before = scene.materials.length;
    applyClassicLook(scene, {
      reconfigure: (change: () => void) => change(),
      json: { source: { exporter: 'osm-okhtyrka@0.1' } } as unknown as LoadedWorld['json'],
    });
    const standards = scene.materials.filter(
      (m): m is StandardMaterial => m instanceof StandardMaterial,
    );
    expect(scene.materials.length).toBe(before + 2);
    expect(standards.map(defineOf)).toEqual([true, true]);
    scene.dispose();
  });

  test('the shader marches the map behind the define, fragment stage only', () => {
    const scene = new Scene(new NullEngine());
    const plugin = new HeightfieldPlugin(new StandardMaterial('x', scene));
    expect(plugin.getCustomCode('vertex')).toBeNull();
    const code = plugin.getCustomCode('fragment')!;
    expect(code.CUSTOM_FRAGMENT_DEFINITIONS).toContain(`#ifdef ${HEIGHTFIELD_DEFINE}`);
    expect(code.CUSTOM_FRAGMENT_DEFINITIONS).toContain('for (int i = 0; i < 14; i++)');
    expect(code.CUSTOM_FRAGMENT_DEFINITIONS).toContain('bellHfWet');
    expect(code.CUSTOM_FRAGMENT_BEFORE_FOG).toContain('color.rgb *=');
    // Ground shade: the baked A (sky visibility) and B (wetness) channels of the same map.
    expect(code.CUSTOM_FRAGMENT_BEFORE_FOG).toContain('#ifdef BELL_HF_GROUND');
    expect(code.CUSTOM_FRAGMENT_BEFORE_FOG).toContain('texture2D(bellHfTex, hfGuv)');
    // Materials without NORMAL (flat meshes) take the normalW fallback branch.
    // Order is the contract: swapping the two assignments between the branches (the exact
    // regression the fix addressed) keeps every bare `toContain` green, so pin the order:
    // #ifdef NORMAL -> vNormalW -> #else -> normalW -> #endif, all inside the outer define.
    // (No unit here compiles the shader: NullEngine has no GLSL, so the normalW-exists-
    // without-NORMAL assumption can only be witnessed by a browser/WebGL run.)
    // Babylon types this chunk string as optional; '' keeps the order asserts below
    // failing (indexOf -1) instead of crashing if the chunk ever goes missing.
    const frag = code.CUSTOM_FRAGMENT_BEFORE_FOG ?? '';
    const iOuter = frag.indexOf(`#ifdef ${HEIGHTFIELD_DEFINE}`);
    const iIf = frag.indexOf('#ifdef NORMAL');
    const iV = frag.indexOf('vec3 hfN = normalize(vNormalW);');
    const iElse = frag.indexOf('#else', iIf);
    const iN = frag.indexOf('vec3 hfN = normalize(normalW);', iElse);
    const iEnd = frag.indexOf('#endif', iN);
    const iOuterEnd = frag.lastIndexOf('#endif');
    expect(iOuter).toBeGreaterThan(-1);
    expect(iIf).toBeGreaterThan(iOuter);
    expect(iV).toBeGreaterThan(iIf);
    expect(iElse).toBeGreaterThan(iV);
    expect(iN).toBeGreaterThan(iElse);
    expect(iEnd).toBeGreaterThan(iN);
    expect(iOuterEnd).toBeGreaterThan(iEnd);
    scene.dispose();
  });

  test('the map description is validated', () => {
    expect(parseHeightfieldMeta(META)?.size).toBe(SIZE);
    expect(parseHeightfieldMeta({ ...META, format: 2 })).toBeNull();
    expect(parseHeightfieldMeta({ ...META, size: 0 })).toBeNull();
    expect(parseHeightfieldMeta(null)).toBeNull();
  });
});
