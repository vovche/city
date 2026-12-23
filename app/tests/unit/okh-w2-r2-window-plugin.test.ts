import { describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { UnregisterAllMaterialPlugins } from '@babylonjs/core/Materials/materialPluginManager';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { applyClassicLook } from '../../src/render/classic-look';
import {
  WINDOW_DEFINE,
  WINDOW_PLUGIN_NAME,
  WindowPlugin,
  isWindowNight,
  setWindowNight,
} from '../../src/render/window-plugin';
import type { LoadedWorld } from '../../src/render/world';

function build(exporter: string, names: string[]) {
  UnregisterAllMaterialPlugins();
  const scene = new Scene(new NullEngine());
  for (const name of names) {
    const mesh = new Mesh(name, scene);
    mesh.material = new PBRMaterial(name, scene);
  }
  const before = scene.materials.length;
  applyClassicLook(scene, {
    reconfigure: (change: () => void) => change(),
    json: { source: { exporter } } as unknown as LoadedWorld['json'],
  });
  return { scene, before };
}

function windowDefine(material: StandardMaterial): boolean | undefined {
  const plugin = material.pluginManager?.getPlugin(WINDOW_PLUGIN_NAME) as WindowPlugin | undefined;
  if (!plugin) return undefined;
  const defines: Record<string, unknown> = {};
  plugin.prepareDefines(defines);
  return defines[WINDOW_DEFINE] === true;
}

describe('window plugin (OKH-W2-R2)', () => {
  test('okhtyrka: facade families get the window define, no extra materials or meshes', () => {
    const { scene, before } = build('osm-okhtyrka@0.1', ['kit_atlas', 'house_facade_tex', 'road']);
    expect(scene.materials.length).toBe(before + 3);
    expect(scene.meshes.length).toBe(3);
    const on = scene.materials
      .filter((m): m is StandardMaterial => m instanceof StandardMaterial)
      .filter(m => windowDefine(m))
      .map(m => m.name)
      .sort();
    expect(on).toEqual(['house_facade_tex', 'kit_atlas']);
    scene.dispose();
  });

  test('a world that is not the city gets no window plugin', () => {
    const { scene } = build('fixture@1', ['kit_atlas']);
    for (const m of scene.materials)
      if (m instanceof StandardMaterial) expect(windowDefine(m)).toBeUndefined();
    scene.dispose();
  });

  test('night is a scene flag: one change marks window materials dirty once', () => {
    const { scene } = build('osm-okhtyrka@0.1', ['kit_atlas']);
    expect(isWindowNight(scene)).toBe(false);
    const material = scene.materials.find(m => m instanceof StandardMaterial)!;
    let dirty = 0;
    const original = material.markAsDirty.bind(material);
    material.markAsDirty = (flag: number) => {
      dirty++;
      original(flag);
    };
    expect(setWindowNight(scene, true)).toBe(true);
    expect(setWindowNight(scene, true)).toBe(false);
    expect(dirty).toBe(1);
    expect(isWindowNight(scene)).toBe(true);
    scene.dispose();
  });

  test('shader: fragment only, keyed behind the define, runs before the facade tint', () => {
    const scene = new Scene(new NullEngine());
    const plugin = new WindowPlugin(new StandardMaterial('kit_atlas', scene));
    expect(plugin.getCustomCode('vertex')).toBeNull();
    const code = plugin.getCustomCode('fragment')!;
    for (const part of Object.values(code)) expect(part).toContain(`#ifdef ${WINDOW_DEFINE}`);
    expect(code.CUSTOM_FRAGMENT_BEFORE_FOG).toContain('bellWinRoom');
    expect(plugin.priority).toBeLessThan(215);
    scene.dispose();
  });
});
