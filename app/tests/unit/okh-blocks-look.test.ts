import { describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { UnregisterAllMaterialPlugins } from '@babylonjs/core/Materials/materialPluginManager';
import { Scene } from '@babylonjs/core/scene';
import { facadeKind, isFacadeMaterial } from '../../src/render/facade-plugin';
import {
  ROOF_DEFINE,
  RoofPlugin,
  isRoofMaterial,
  registerRoofPlugin,
} from '../../src/render/roof-plugin';
import { KIT_DEFINE, WindowPlugin } from '../../src/render/window-plugin';

describe('blocks look plugins', () => {
  test('roof plugin only covers flat-roof bitumen materials', () => {
    const scene = new Scene(new NullEngine());
    expect(isRoofMaterial(new StandardMaterial('roof_flat', scene))).toBe(true);
    expect(isRoofMaterial(new StandardMaterial('outdoor-batch/roof_flat/t1', scene))).toBe(true);
    expect(isRoofMaterial(new StandardMaterial('roof_slate', scene))).toBe(false);
    const flat = new StandardMaterial('roof_flat', scene);
    const plugin = new RoofPlugin(flat);
    const defines: Record<string, unknown> = {};
    plugin.prepareDefines(defines);
    expect(defines[ROOF_DEFINE]).toBe(true);
    const slate = new RoofPlugin(new StandardMaterial('roof_slate', scene));
    const slateDefines: Record<string, unknown> = {};
    slate.prepareDefines(slateDefines);
    expect(slateDefines[ROOF_DEFINE]).toBe(false);
    const code = plugin.getCustomCode('fragment')!;
    expect(code.CUSTOM_FRAGMENT_UPDATE_DIFFUSE).toContain('#ifdef BELL_ROOF_LOOK');
    expect(code.CUSTOM_FRAGMENT_UPDATE_DIFFUSE).toContain('float rpatch');
    scene.dispose();
  });

  test('roof plugin registers for converted StandardMaterials once', () => {
    UnregisterAllMaterialPlugins();
    registerRoofPlugin();
    const scene = new Scene(new NullEngine());
    const material = new StandardMaterial('roof_flat', scene);
    expect(material.pluginManager?.getPlugin('BellRoof')).toBeInstanceOf(RoofPlugin);
    scene.dispose();
  });

  test('facade wall family recognises prefixed batch names', () => {
    const scene = new Scene(new NullEngine());
    expect(facadeKind(new StandardMaterial('panel_gray_tex_c', scene))).toBe(2);
    expect(facadeKind(new StandardMaterial('outdoor-batch/panel_gray_tex/t1', scene))).toBe(2);
    expect(facadeKind(new StandardMaterial('brick_red_tex_b', scene))).toBe(1);
    expect(facadeKind(new StandardMaterial('kit_atlas', scene))).toBe(0);
    expect(isFacadeMaterial(new StandardMaterial('outdoor-batch/panel_gray_tex/t1', scene))).toBe(
      true,
    );
    scene.dispose();
  });

  test('window plugin marks kit-atlas materials for slot-based windows', () => {
    const scene = new Scene(new NullEngine());
    const material = new StandardMaterial('outdoor-batch/panel_gray_tex/t1', scene);
    material.diffuseTexture = { url: '/okhtyrka/atlases/kit-atlas.png' } as never;
    const plugin = new WindowPlugin(material);
    const defines: Record<string, unknown> = {};
    plugin.prepareDefines(defines);
    expect(defines[KIT_DEFINE]).toBe(true);
    const code = plugin.getCustomCode('fragment')!;
    expect(code.CUSTOM_FRAGMENT_UPDATE_DIFFUSE).toContain('bellWinSlot');
    expect(code.CUSTOM_FRAGMENT_BEFORE_FOG).toContain('bellWinRoom');
    scene.dispose();
  });
});
