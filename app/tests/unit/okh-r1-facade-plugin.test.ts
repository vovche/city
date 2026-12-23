import { describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { UnregisterAllMaterialPlugins } from '@babylonjs/core/Materials/materialPluginManager';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { applyClassicLook } from '../../src/render/classic-look';
import { FACADE_DEFINE, FacadePlugin, isFacadeMaterial } from '../../src/render/facade-plugin';
import type { LoadedWorld } from '../../src/render/world';

function worldOf(exporter: string) {
  return {
    reconfigure: (change: () => void) => change(),
    json: { source: { exporter } } as unknown as LoadedWorld['json'],
  };
}

function build(exporter: string, names: string[]) {
  UnregisterAllMaterialPlugins();
  const scene = new Scene(new NullEngine());
  for (const name of names) {
    const mesh = new Mesh(name, scene);
    mesh.material = new PBRMaterial(name, scene);
  }
  const before = scene.materials.length;
  applyClassicLook(scene, worldOf(exporter));
  return { scene, before };
}

function defineOf(material: StandardMaterial): boolean {
  const defines: Record<string, unknown> = {};
  const plugin = material.pluginManager?.getPlugin('BellFacade') as FacadePlugin | undefined;
  expect(plugin).toBeDefined();
  plugin!.prepareDefines(defines);
  return defines[FACADE_DEFINE] === true;
}

describe('facade plugin (OKH-R1)', () => {
  test('okhtyrka: facade families get the define, others do not, material count unchanged', () => {
    const names = [
      'house_facade_tex',
      'kit_atlas',
      'panel_gray_tex',
      'brick_red_tex',
      'road_minor',
    ];
    const { scene, before } = build('osm-okhtyrka@0.1', names);
    const standards = scene.materials.filter(
      (m): m is StandardMaterial => m instanceof StandardMaterial,
    );
    // PBR originals stay in the scene, one StandardMaterial twin per PBR: no extra materials
    // beyond the conversion itself.
    expect(scene.materials.length).toBe(before + names.length);
    const enabled = standards.filter(defineOf).map(m => m.name);
    expect(enabled.sort()).toEqual(
      ['brick_red_tex', 'house_facade_tex', 'kit_atlas', 'panel_gray_tex'].sort(),
    );
    scene.dispose();
  });

  test('a world that is not the city gets no plugin', () => {
    const { scene } = build('fixture@1', ['kit_atlas', 'panel_gray_tex']);
    for (const m of scene.materials) {
      if (m instanceof StandardMaterial)
        expect(m.pluginManager?.getPlugin('BellFacade')).toBeFalsy();
    }
    scene.dispose();
  });

  test('a fresh batch-like material (name carries the texture url) is recognised', () => {
    const scene = new Scene(new NullEngine());
    const material = new StandardMaterial('outdoor-batch/c1_2|/okhtyrka/kit-atlas.png|x', scene);
    expect(isFacadeMaterial(material)).toBe(true);
    expect(isFacadeMaterial(new StandardMaterial('road_minor', scene))).toBe(false);
    scene.dispose();
  });

  test('shader code is injected only for the fragment stage, behind the define', () => {
    const scene = new Scene(new NullEngine());
    const plugin = new FacadePlugin(new StandardMaterial('kit_atlas', scene));
    expect(plugin.getCustomCode('vertex')).toBeNull();
    const code = plugin.getCustomCode('fragment')!;
    expect(code.CUSTOM_FRAGMENT_UPDATE_DIFFUSE).toContain(`#ifdef ${FACADE_DEFINE}`);
    expect(code.CUSTOM_FRAGMENT_UPDATE_DIFFUSE).toContain('smoothstep(0.0, 3.5');
    scene.dispose();
  });
});
