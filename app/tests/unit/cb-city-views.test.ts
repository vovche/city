import { afterEach, describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Scene } from '@babylonjs/core/scene';
import {
  BLUEPRINT_CLEAR,
  BLUEPRINT_FOG,
  DEFAULT_CITY_VIEW_MODE,
  ROOF_FAMILY,
  VIEW_CATEGORY,
  cityViewLook,
  cityViewMode,
  setCityViewMode,
  updateCityViewNaturalLook,
} from '../../src/render/city-view';
import {
  CITY_VIEW_DEFINE,
  CITY_VIEW_PLUGIN_NAME,
  CityViewPlugin,
} from '../../src/render/city-view-plugin';
import { attachEditorViewPlugins } from '../../src/render/editor-view-plugins';
import { selectionDimensions } from '../../src/build/hud-controller';
import { open, type Harness } from './cb-b0-harness';

let h: Harness | null = null;
afterEach(() => {
  h?.close();
  h = null;
});

describe('city views — semantic material classes', () => {
  test('ground families map to grass, asphalt, paving, yards, markings, water and trees', () => {
    const cat = (name: string, family: Parameters<typeof cityViewLook>[1]) =>
      cityViewLook(name, family).category;
    expect(cat('green_grass', 'zone')).toBe(VIEW_CATEGORY.ground);
    expect(cat('terrain', 'zone')).toBe(VIEW_CATEGORY.ground);
    expect(cityViewLook('terrain', 'zone').category).toBe(VIEW_CATEGORY.ground);
    expect(cityViewLook('horizon').category).toBe(VIEW_CATEGORY.ground);
    expect(cat('sand_shore', 'zone')).toBe(VIEW_CATEGORY.sand);
    expect(cat('shoulder_dirt', 'dirt')).toBe(VIEW_CATEGORY.dirt);
    expect(cat('road_minor', 'asphalt-road')).toBe(VIEW_CATEGORY.road);
    expect(cat('road_asphalt', 'asphalt-plain')).toBe(VIEW_CATEGORY.road);
    expect(cat('sidewalk', 'paving')).toBe(VIEW_CATEGORY.paving);
    expect(cat('road_marking', 'marking')).toBe(VIEW_CATEGORY.marking);
    expect(cat('region_road_1', 'none')).toBe(VIEW_CATEGORY.road);
    expect(cat('water', 'none')).toBe(VIEW_CATEGORY.water);
    expect(cat('tree_canopy/outdoor-batch/oak/key', 'none')).toBe(VIEW_CATEGORY.tree);
    expect(cat('tree_bark_birch', 'none')).toBe(VIEW_CATEGORY.bark);
    expect(cat('tree_bark_dark', 'none')).toBe(VIEW_CATEGORY.bark);
    expect(cat('tree_foliage_oak', 'none')).toBe(VIEW_CATEGORY.tree);
    expect(cat('city-sky-mat', 'none')).toBe(VIEW_CATEGORY.sky);
    expect(cat('edit/roads', 'none')).toBe(VIEW_CATEGORY.none);
    expect(cat('some_unknown_mesh_material', 'none')).toBe(VIEW_CATEGORY.detail);
  });

  test('building names pick wall, roof (with its colour family) or a per-fragment split', () => {
    const roofRed = cityViewLook('roof_red');
    const roofGreen = cityViewLook('roof_green');
    const roofMetal = cityViewLook('roof_metal');
    for (const look of [roofRed, roofGreen, roofMetal])
      expect(look.category).toBe(VIEW_CATEGORY.roof);
    expect(roofRed.family).toBe(ROOF_FAMILY.red);
    expect(roofGreen.family).toBe(ROOF_FAMILY.green);
    expect(roofMetal.family).toBe(ROOF_FAMILY.metal);
    expect(cityViewLook('house_brick_red', 'none').category).toBe(VIEW_CATEGORY.wall);
    expect(cityViewLook('kit_atlas').category).toBe(VIEW_CATEGORY.wall);
    expect(cityViewLook('glass').category).toBe(VIEW_CATEGORY.glass);
    expect(cityViewLook('outdoor-batch/roof_red/key').category).toBe(VIEW_CATEGORY.roof);
    expect(cityViewLook('outdoor-batch/roof_red/key').family).toBe(ROOF_FAMILY.red);
    // Seeds vary the tone between buildings but are stable per source material.
    expect(cityViewLook('roof_red').seed).toBe(cityViewLook('outdoor-batch/roof_red/other').seed);
    expect(cityViewLook('roof_red').seed).not.toBe(cityViewLook('roof_green').seed);
    expect(cityViewLook('roof_red').seed).toBeGreaterThanOrEqual(0);
    expect(cityViewLook('roof_red').seed).toBeLessThan(1);
  });
});

describe('city views — scene state and plugin', () => {
  test('blueprint saves natural canvas colours and restores them on leaving', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      scene.clearColor = new Color4(0.1, 0.2, 0.3, 1);
      scene.fogColor = new Color3(0.4, 0.5, 0.6);
      expect(cityViewMode(scene)).toBe('reality');
      expect(DEFAULT_CITY_VIEW_MODE).toBe('urban');
      setCityViewMode(scene, 'urban');
      expect([scene.clearColor.r, scene.clearColor.g, scene.clearColor.b]).toEqual([0.1, 0.2, 0.3]);
      setCityViewMode(scene, 'blueprint');
      expect(scene.clearColor.r).toBeCloseTo(BLUEPRINT_CLEAR[0], 9);
      expect(scene.fogColor.b).toBeCloseTo(BLUEPRINT_FOG[2], 9);
      // A quality/night update while blueprint is active refreshes the saved natural colours.
      scene.clearColor.set(0.7, 0.8, 0.9, 1);
      scene.fogColor.set(0.6, 0.7, 0.8);
      updateCityViewNaturalLook(scene);
      expect(scene.clearColor.r).toBeCloseTo(BLUEPRINT_CLEAR[0], 9);
      setCityViewMode(scene, 'reality');
      expect([scene.clearColor.r, scene.clearColor.g, scene.clearColor.b]).toEqual([0.7, 0.8, 0.9]);
      expect([scene.fogColor.r, scene.fogColor.g, scene.fogColor.b]).toEqual([0.6, 0.7, 0.8]);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  test('the plugin enables its define on Standard and PBR city materials, not editor paint', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const std = new StandardMaterial('roof_red', scene);
      const pStd = new CityViewPlugin(std);
      const d: Record<string, unknown> = {};
      pStd.prepareDefines(d);
      expect(d[CITY_VIEW_DEFINE]).toBe(true);
      expect(pStd.getCustomCode('fragment')!.CUSTOM_FRAGMENT_BEFORE_LIGHTS).toContain(
        'bellViewStyle(bellViewInfo, baseColor.rgb * diffuseColor',
      );
      expect(pStd.getCustomCode('fragment')!.CUSTOM_FRAGMENT_BEFORE_FOG).toContain('color.rgb');
      expect(pStd.getUniforms().ubo).toContainEqual({
        name: 'bellViewInfo',
        size: 4,
        type: 'vec4',
      });

      const pbr = new PBRMaterial('tree_foliage_oak', scene);
      const pPbr = new CityViewPlugin(pbr);
      const dp: Record<string, unknown> = {};
      pPbr.prepareDefines(dp);
      expect(dp[CITY_VIEW_DEFINE]).toBe(true);
      const frag = pPbr.getCustomCode('fragment')!;
      expect(frag.CUSTOM_FRAGMENT_BEFORE_LIGHTS).toContain('surfaceAlbedo.rgb = pow(');
      expect(frag.CUSTOM_FRAGMENT_BEFORE_FOG).toContain('finalColor.rgb = pow(');
      expect(frag.CUSTOM_FRAGMENT_DEFINITIONS).toContain('vec3 bellViewHarmonize(');

      const edit = new StandardMaterial('edit/roads', scene);
      const pEdit = new CityViewPlugin(edit);
      const de: Record<string, unknown> = {};
      pEdit.prepareDefines(de);
      expect(de[CITY_VIEW_DEFINE]).toBe(false);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  test('editor plugins attach the view shader to existing/new Standard and PBR materials and reset on dispose', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const std = new StandardMaterial('roof_red', scene);
      const pbr = new PBRMaterial('tree_foliage_oak', scene);
      const attached = attachEditorViewPlugins(scene);
      expect(std.pluginManager?.getPlugin(CITY_VIEW_PLUGIN_NAME)).toBeDefined();
      expect(pbr.pluginManager?.getPlugin(CITY_VIEW_PLUGIN_NAME)).toBeDefined();
      const later = new StandardMaterial('water', scene);
      expect(later.pluginManager?.getPlugin(CITY_VIEW_PLUGIN_NAME)).toBeDefined();
      setCityViewMode(scene, 'blueprint');
      attached.dispose();
      expect(cityViewMode(scene)).toBe('reality');
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
});

describe('city views — editor defaults, blueprint guides and sizes', () => {
  test('the editor opens in urban view, switches to reality/blueprint, keeps session bytes', () => {
    h = open();
    const e = h.editor;
    const scene = (e as unknown as { o: { scene: Scene } }).o.scene;
    const before = e.fileText();
    expect(e.viewMode).toBe('urban');
    expect(cityViewMode(scene)).toBe('urban');
    expect(scene.getMeshByName('edit/guides-grid')).toBeNull();
    e.setViewMode('blueprint');
    expect(e.viewMode).toBe('blueprint');
    expect(scene.clearColor.r).toBeCloseTo(BLUEPRINT_CLEAR[0], 9);
    const grid = scene.getMeshByName('edit/guides-grid');
    const city = scene.getMeshByName('edit/guides-city');
    expect(grid).toBeTruthy();
    expect(city).toBeTruthy();
    expect(grid!.isEnabled()).toBe(true);
    expect(city!.isEnabled()).toBe(true);
    e.hudView.render();
    expect(h.hudModels.at(-1)!.viewMode).toBe('blueprint');
    expect(e.fileText()).toBe(before);
    e.setViewMode('reality');
    expect(e.viewMode).toBe('reality');
    expect(grid!.isEnabled()).toBe(false);
    expect(e.hudView);
    e.hudView.render();
    expect(h.hudModels.at(-1)!.viewMode).toBe('reality');
    expect(e.fileText()).toBe(before);
  });

  test('blueprint selection dimensions report footprint sides or fence length', () => {
    h = open();
    const store = h.editor.store;
    expect(selectionDimensions(store, { kind: 'building', index: 0 })).toBe('10×10 м');
    h.editor.fenceAddPoint([0, 0]);
    h.editor.fenceAddPoint([30, 40]);
    h.editor.fenceFinish();
    const fence = h.editor.fences[0]!;
    expect(selectionDimensions(store, { kind: 'placed', id: fence.id })).toBe('50 м');
    h.editor.plantTree([100, 100]);
    const tree = h.editor.trees[0]!;
    expect(selectionDimensions(store, { kind: 'placed', id: tree.id })).toBe('');
  });
});
