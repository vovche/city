import { afterEach, describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Material } from '@babylonjs/core/Materials/material';
import { UnregisterAllMaterialPlugins } from '@babylonjs/core/Materials/materialPluginManager';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { applyClassicLook, CITY_GRADE } from '../../src/render/classic-look';
import {
  CITY_SKY,
  CitySkyPlugin,
  SKY_DEFINE,
  SKY_PLUGIN_NAME,
  configureCitySky,
  ensureCitySky,
  toneMapDisplay,
} from '../../src/render/city-sky';
import { buildNoisePixels } from '../../src/render/sky-noise';
import {
  WATER_DEFINE,
  WATER_PLUGIN_NAME,
  WaterPlugin,
  waterMaterialFor,
} from '../../src/render/water-plugin';
import type { LoadedWorld } from '../../src/render/world';

afterEach(() => UnregisterAllMaterialPlugins());

describe('shared sky/water noise tile', () => {
  test('is deterministic, seamless and uses all four channels', () => {
    const size = 48;
    const a = buildNoisePixels(size);
    const b = buildNoisePixels(size);
    expect(a.length).toBe(size * size * 4);
    expect(Array.from(a)).toEqual(Array.from(b));
    const stats = [0, 1, 2, 3].map(channel => {
      let min = 255;
      let max = 0;
      let sum = 0;
      let sumSq = 0;
      for (let i = channel; i < a.length; i += 4) {
        const v = a[i]!;
        min = Math.min(min, v);
        max = Math.max(max, v);
        sum += v;
        sumSq += v * v;
      }
      const n = size * size;
      return { min, max, variance: sumSq / n - (sum / n) ** 2 };
    });
    for (const s of stats) {
      expect(s.min).toBeLessThan(70);
      expect(s.max).toBeGreaterThan(185);
      expect(s.variance).toBeGreaterThan(200);
    }
    // Periodic lattice: the wrap seam is no rougher than the neighbouring interior columns.
    const wrap = [0, 1, 2, 3].map(ch => {
      let seam = 0;
      let inner = 0;
      for (let y = 0; y < size; y++) {
        seam += Math.abs(a[y * size * 4 + ch]! - a[(y * size + size - 1) * 4 + ch]!);
        inner += Math.abs(a[(y * size + 1) * 4 + ch]! - a[y * size * 4 + ch]!);
      }
      return { seam: seam / size, inner: inner / size };
    });
    for (const w of wrap) expect(w.seam).toBeLessThan(w.inner * 2 + 6);
  });
});

describe('city sky palette and cloud shader', () => {
  test('graded horizon is the tone-mapped fog colour; low uses the raw haze colour', () => {
    const { exposure, contrast } = CITY_GRADE;
    const display = toneMapDisplay(CITY_SKY.day.hazeInput, exposure, contrast);
    // Tone mapping shifts the working haze input: pale blue-grey, lighter than it, not white.
    expect(display[0]).toBeGreaterThan(CITY_SKY.day.hazeInput[0]);
    expect(display[0]).toBeLessThan(display[1]);
    expect(display[1]).toBeLessThan(display[2]);
    expect(display[2]).toBeLessThan(0.85);
    expect(toneMapDisplay([0.02, 0.03, 0.05], exposure, contrast)[0]).toBeLessThan(0.05);

    const scene = new Scene(new NullEngine());
    try {
      const graded = configureCitySky(scene, { graded: true, night: false, exposure, contrast });
      expect(graded.horizon).toEqual(display);
      expect(graded.fogColor).toEqual(CITY_SKY.day.hazeInput);
      expect(graded.coverage).toBeGreaterThan(0.5);
      const low = configureCitySky(scene, { graded: false, night: false, exposure, contrast });
      expect(low.horizon).toEqual(CITY_SKY.day.hazeInput);
      expect(low.fogColor).toEqual(CITY_SKY.day.hazeInput);
      expect(low.waterDeepGreen).toEqual(CITY_SKY.waterDisplay.dayDeepGreen);
      const night = configureCitySky(scene, { graded: true, night: true, exposure, contrast });
      expect(night.horizon[2]).toBeLessThan(0.3);
      expect(night.waterDeepBlue).toEqual(CITY_SKY.waterGraded.nightDeepBlue);
    } finally {
      scene.dispose();
    }
  });

  test('a plugin injects the cloud shader and the sky dome carries it', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const material = new StandardMaterial('sky-test', scene);
      const plugin = new CitySkyPlugin(material);
      const defines: Record<string, unknown> = {};
      plugin.prepareDefines(defines);
      expect(defines[SKY_DEFINE]).toBe(true);
      const samplers: string[] = [];
      plugin.getSamplers(samplers);
      expect(samplers).toEqual(['bellSkyTex']);
      const vertex = plugin.getCustomCode('vertex')!;
      expect(vertex.CUSTOM_VERTEX_DEFINITIONS).toContain('varying vec3 bellSkyDir;');
      expect(vertex.CUSTOM_VERTEX_MAIN_END).toContain('normalize(position)');
      const fragment = plugin.getCustomCode('fragment')!;
      expect(fragment.CUSTOM_FRAGMENT_DEFINITIONS).toContain('uniform sampler2D bellSkyTex;');
      expect(fragment.CUSTOM_FRAGMENT_DEFINITIONS).toContain('bellSkyColor');
      expect(fragment.CUSTOM_FRAGMENT_DEFINITIONS).toContain('texture2D(bellSkyTex');
      expect(fragment.CUSTOM_FRAGMENT_BEFORE_FOG).toContain('bellSkyColor(normalize(bellSkyDir))');
      expect(plugin.getUniforms().ubo?.map(u => u.name)).toEqual([
        'bellSkyA',
        'bellSkyB',
        'bellSkyC',
        'bellSkyD',
        'bellSkyE',
        'bellSkyF',
        'bellSkyG',
      ]);

      const sky = ensureCitySky(scene);
      expect(sky.name).toBe('city-sky');
      expect(sky.infiniteDistance).toBe(true);
      expect(ensureCitySky(scene)).toBe(sky);
      const skyMaterial = sky.material as StandardMaterial;
      expect(skyMaterial.pluginManager?.getPlugin(SKY_PLUGIN_NAME)).toBeDefined();
      expect(skyMaterial.fogEnabled).toBe(false);
      expect(skyMaterial.imageProcessingConfiguration.isEnabled).toBe(false);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
});

describe('one shared water shader', () => {
  test('shader computes world-space ripples, Fresnel reflection and a sun glint', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const material = new StandardMaterial('water', scene);
      const plugin = new WaterPlugin(material);
      const defines: Record<string, unknown> = {};
      plugin.prepareDefines(defines);
      expect(defines[WATER_DEFINE]).toBe(true);
      material.name = 'road_minor';
      plugin.prepareDefines(defines);
      expect(defines[WATER_DEFINE]).toBe(false);
      material.name = 'water';
      plugin.prepareDefines(defines);
      expect(defines[WATER_DEFINE]).toBe(true);
      const code = plugin.getCustomCode('fragment')!;
      const all = `${code.CUSTOM_FRAGMENT_DEFINITIONS}\n${code.CUSTOM_FRAGMENT_BEFORE_FOG}`;
      expect(code.CUSTOM_FRAGMENT_DEFINITIONS).toContain('uniform sampler2D bellWaterTex;');
      expect(all).toContain('texture2D(bellWaterTex, wp * 0.036');
      expect(all).toContain('pow(1.0 - ndv, 5.0)');
      expect(all).toContain('reflect(-V, N)');
      expect(all).toContain('color.rgb = col;');
      expect(all).not.toContain('bellHf');
      const samplers: string[] = [];
      plugin.getSamplers(samplers);
      expect(samplers).toEqual(['bellWaterTex']);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  test('every tile water material folds into one shared StandardMaterial', () => {
    UnregisterAllMaterialPlugins();
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const sourceName: Record<string, string> = {
        'water-a': 'water',
        'water-b': 'water',
        wall: 'road_minor',
        'region-lake': 'region_water',
      };
      const meshes = ['water-a', 'water-b', 'wall', 'region-lake'].map(name => {
        const mesh = new Mesh(name, scene);
        const source = new PBRMaterial(sourceName[name]!, scene);
        mesh.material = source;
        return mesh;
      });
      applyClassicLook(scene, {
        reconfigure: (change: () => void) => change(),
        json: { source: { exporter: 'osm-okhtyrka@0.1' } } as unknown as LoadedWorld['json'],
      });
      const a = meshes[0]!.material as StandardMaterial;
      const b = meshes[1]!.material as StandardMaterial;
      const wall = meshes[2]!.material as StandardMaterial;
      expect(a).toBeInstanceOf(StandardMaterial);
      expect(a.name).toBe('water');
      expect(a).toBe(b);
      expect(a).toBe(waterMaterialFor(scene));
      expect(a).not.toBe(wall);
      // The outer 15.6 km region exports its lakes and rivers as region_water.
      expect(meshes[3]!.material).toBe(a);
      expect(a.pluginManager?.getPlugin(WATER_PLUGIN_NAME)).toBeDefined();
      expect(a.transparencyMode).toBe(Material.MATERIAL_OPAQUE);
      // A disposed shared material is rebuilt for the next tile instead of being reused.
      a.dispose(false, false);
      const rebuilt = waterMaterialFor(scene);
      expect(rebuilt).not.toBe(a);
      expect(rebuilt.name).toBe('water');
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
});
