// Review of 51be1fd (cb-city-views.md, non-blockers 1–6 and 9): the palette must not be re-tinted
// by the material's own colours, metal roofs keep their colour, paths/doors are classified right,
// looks are cached, urban water and blueprint night are composed after the plugins that write the
// colour, and a closed editor reports the scene's real view. Shader order is checked on Babylon's
// real StandardMaterial fragment with the production plugin manager.
import { describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import type { Material } from '@babylonjs/core/Materials/material';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Scene } from '@babylonjs/core/scene';
import { defaultPixelShader } from '@babylonjs/core/Shaders/default.fragment';
import {
  ROOF_FAMILY,
  VIEW_CATEGORY,
  cityViewLook,
  cityViewLookFor,
  setCityViewMode,
} from '../../src/render/city-view';
import { CITY_VIEW_PLUGIN_NAME, CityViewPlugin } from '../../src/render/city-view-plugin';
import { ROOF_COLOURS } from '../../src/render/city-view-shader';
import { WaterPlugin } from '../../src/render/water-plugin';
import { WindowPlugin } from '../../src/render/window-plugin';
import { closedEditorModel } from '../../src/build/build-mode';
import names from '../fixtures/okhtyrka-material-names.json';

function withScene(run: (scene: Scene) => void): void {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    run(scene);
  } finally {
    scene.dispose();
    engine.dispose();
  }
}

type Injector = (eventData: object, existing?: unknown) => (type: string, code: string) => string;

/** Babylon's StandardMaterial fragment with every active plugin's code injected, as at compile. */
function composedFragment(material: Material): string {
  const manager = material.pluginManager as unknown as { _injectCustomCode: Injector };
  return manager._injectCustomCode({})('fragment', defaultPixelShader.shader);
}

function order(code: string, ...needles: string[]): number[] {
  return needles.map(needle => {
    const at = code.indexOf(needle);
    if (at < 0) throw new Error(`not in the composed shader: ${needle}`);
    return at;
  });
}
const ascending = (list: number[]): boolean => list.every((v, i) => i === 0 || list[i - 1]! < v);

describe('city views review — shader composition', () => {
  test('1: the palette replaces baseColor and neutralises diffuseColor and the ambient tint', () => {
    withScene(scene => {
      const material = new StandardMaterial('house_brick_red', scene);
      new CityViewPlugin(material);
      const code = composedFragment(material);
      const at = order(
        code,
        'vec3 diffuseColor=vDiffuseColor.rgb',
        'vec3 baseAmbientColor=vec3(1.,1.,1.)',
        'bellViewStyle(bellViewInfo, baseColor.rgb * diffuseColor',
        'diffuseColor = vec3(1.0);',
        'bellViewAmbient = vec3(bellViewLuma(vAmbientColor));',
        '#define vAmbientColor bellViewAmbient',
        'vec3 finalDiffuse=clamp(',
      );
      expect(ascending(at)).toBe(true);
      // Every later use of the ambient uniform goes through the neutralised value.
      const tail = code.slice(at[5]!);
      expect(tail).toContain('+vAmbientColor,0.0,1.0)*baseColor.rgb');
    });
  });

  test('5: urban water is restyled after the water plugin wrote its colour, before the fog', () => {
    withScene(scene => {
      const water = new StandardMaterial('water', scene);
      new WaterPlugin(water);
      new CityViewPlugin(water);
      const code = composedFragment(water);
      const at = order(
        code,
        'vec4 color=vec4(',
        '    color.rgb = col;',
        'color.rgb = bellViewWater(color.rgb);',
        '#define CUSTOM_FRAGMENT_BEFORE_FOG',
        '#include<fogFragment>',
      );
      expect(ascending(at)).toBe(true);
      expect(cityViewLook('water').category).toBe(VIEW_CATEGORY.water);
    });
  });

  test('6: blueprint paper overwrites window light and emissive, whatever the time of day', () => {
    withScene(scene => {
      const facade = new StandardMaterial('house_brick_red', scene);
      new WindowPlugin(facade);
      new CityViewPlugin(facade);
      const code = composedFragment(facade);
      const at = order(
        code,
        'vec4 color=vec4(clamp(finalDiffuse*baseAmbientColor+finalSpecular+reflectionColor.rgb+emissiveColor',
        'if (bellWinM > 0.01) {',
        'else color.rgb = bellView.rgb * bellViewPaperShade(normalW);',
        '#include<fogFragment>',
      );
      expect(ascending(at)).toBe(true);
      expect(facade.pluginManager!.getPlugin(CITY_VIEW_PLUGIN_NAME)!.priority).toBeGreaterThan(
        facade.pluginManager!.getPlugin('BellWindow')!.priority,
      );
    });
  });
});

describe('city views review — material classes', () => {
  test('2: metal roofs keep their named colour, each family distinct and of its hue', () => {
    expect(cityViewLook('roof_metal_red').family).toBe(ROOF_FAMILY.metalRed);
    expect(cityViewLook('roof_metal_green').family).toBe(ROOF_FAMILY.metalGreen);
    expect(cityViewLook('roof_metal_blue').family).toBe(ROOF_FAMILY.metalBlue);
    expect(cityViewLook('roof_metal_brown').family).toBe(ROOF_FAMILY.metalBrown);
    const colours = Object.values(ROOF_FAMILY)
      .filter(f => f !== ROOF_FAMILY.auto)
      .map(f => ROOF_COLOURS[f]!.join(','));
    expect(new Set(colours).size).toBe(colours.length);
    const [r, g, b] = [0, 1, 2];
    const red = ROOF_COLOURS[ROOF_FAMILY.metalRed]!;
    const green = ROOF_COLOURS[ROOF_FAMILY.metalGreen]!;
    const blue = ROOF_COLOURS[ROOF_FAMILY.metalBlue]!;
    const brown = ROOF_COLOURS[ROOF_FAMILY.metalBrown]!;
    expect(red[r]!).toBeGreaterThan(Math.max(red[g]!, red[b]!));
    expect(green[g]!).toBeGreaterThan(Math.max(green[r]!, green[b]!));
    expect(blue[b]!).toBeGreaterThan(Math.max(blue[r]!, blue[g]!));
    expect(brown[r]! > brown[g]! && brown[g]! > brown[b]!).toBe(true);
  });

  test('3: house paths are paving, doors are building details (every package name)', () => {
    expect(cityViewLook('house_path').category).toBe(VIEW_CATEGORY.paving);
    expect(cityViewLook('door_wood').category).toBe(VIEW_CATEGORY.detail);
    const tokens = (name: string) => new Set(name.split(/[^a-z0-9]+/));
    const doors = names.materials.filter(name => tokens(name).has('door'));
    const paths = names.materials.filter(name => /^house_path/.test(name));
    expect(doors.length).toBeGreaterThan(0);
    for (const name of doors) expect([name, cityViewLook(name).category]).toEqual([name, 11]);
    for (const name of paths) expect([name, cityViewLook(name).category]).toEqual([name, 3]);
  });

  test('4: the look of a live material is cached and refreshed on rename or texture change', () => {
    withScene(scene => {
      const material = new StandardMaterial('roof_red', scene);
      const first = cityViewLookFor(material);
      expect(first.category).toBe(VIEW_CATEGORY.roof);
      expect(cityViewLookFor(material)).toBe(first);
      material.name = 'house_brick_red';
      expect(cityViewLookFor(material).category).toBe(VIEW_CATEGORY.wall);
      material.name = 'mystery_mesh';
      expect(cityViewLookFor(material).category).toBe(VIEW_CATEGORY.detail);
      const texture = new Texture(null, scene);
      texture.name = 'ground-asphalt';
      material.diffuseTexture = texture;
      expect(cityViewLookFor(material).category).toBe(VIEW_CATEGORY.road);
      const plugin = material.pluginManager?.getPlugin(CITY_VIEW_PLUGIN_NAME) ?? null;
      expect(plugin).toBeNull();
      const attached = new CityViewPlugin(material);
      expect(attached.look).toBe(cityViewLookFor(material));
    });
  });
});

describe('city views review — editor state', () => {
  test('9: a closed editor shows the view the scene is really in', () => {
    withScene(scene => {
      expect(closedEditorModel(scene, 'old package').viewMode).toBe('reality');
      setCityViewMode(scene, 'blueprint');
      expect(closedEditorModel(scene, 'old package').viewMode).toBe('blueprint');
      setCityViewMode(scene, 'reality');
    });
  });
});
