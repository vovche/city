// OKH-W3-B1: facade relief companion (`<atlas>-nha.webp`): loading, plugin defines, shader hooks.
import { afterEach, describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { UnregisterAllMaterialPlugins } from '@babylonjs/core/Materials/materialPluginManager';
import { Scene } from '@babylonjs/core/scene';
import {
  FACADE_DEFINE,
  FACADE_PLUGIN_NAME,
  FacadePlugin,
  registerFacadePlugin,
} from '../../src/render/facade-plugin';
import {
  NHA_DEFINE,
  WINDOW_PLUGIN_NAME,
  WindowPlugin,
  WINDOW_GLASS_HEIGHT,
} from '../../src/render/window-plugin';
import {
  atlasUrlResolver,
  getAtlasRelief,
  reliefUrlOf,
  resetAtlasDownloads,
  setAtlasRelief,
  shareAtlasTextures,
} from '../../src/render/shared-textures';

const ATLAS = 'atlases/0e718a4df460350d.webp';

function nhaTexture(scene: Scene): RawTexture {
  return RawTexture.CreateRGBATexture(new Uint8Array(4 * 4 * 4), 4, 4, scene);
}

function setup(name = 'kit_atlas') {
  UnregisterAllMaterialPlugins();
  const scene = new Scene(new NullEngine());
  registerFacadePlugin();
  const atlas = new Texture(null, scene);
  atlas.updateURL(`data:blob:x/${ATLAS}`);
  const material = new StandardMaterial(name, scene);
  material.diffuseTexture = atlas;
  return { scene, atlas, material };
}

function defines(material: StandardMaterial): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  (material.pluginManager?.getPlugin(WINDOW_PLUGIN_NAME) as WindowPlugin).prepareDefines(out);
  return out;
}

afterEach(() => {
  UnregisterAllMaterialPlugins();
  resetAtlasDownloads();
});

describe('facade relief companion', () => {
  test('relief url sits next to the atlas file', () => {
    expect(reliefUrlOf(`https://h/okhtyrka/${ATLAS}`)).toBe(
      'https://h/okhtyrka/atlases/0e718a4df460350d-nha.webp',
    );
  });

  test('without a relief the define is off and nothing blocks the material', () => {
    const { scene, material } = setup();
    expect(defines(material)[NHA_DEFINE]).toBe(false);
    const plugin = material.pluginManager?.getPlugin(WINDOW_PLUGIN_NAME) as WindowPlugin;
    expect(plugin.isReadyForSubMesh()).toBe(true);
    scene.dispose();
  });

  test('a ready relief turns the define on without adding materials; it goes with its atlas', () => {
    const { scene, atlas, material } = setup();
    const materials = scene.materials.length;
    const texture = nhaTexture(scene);
    setAtlasRelief(scene, atlas, texture);
    expect(scene.materials.length).toBe(materials);
    expect(getAtlasRelief(atlas)?.state).toBe('ready');
    expect(defines(material)[NHA_DEFINE]).toBe(true);
    let disposed = false;
    texture.onDisposeObservable.addOnce(() => (disposed = true));
    atlas.dispose();
    expect(getAtlasRelief(atlas)).toBeUndefined();
    expect(disposed).toBe(true);
    scene.dispose();
  });

  test('a failed relief keeps the colour-key look', () => {
    const { scene, atlas, material } = setup();
    setAtlasRelief(scene, atlas, null);
    expect(getAtlasRelief(atlas)?.state).toBe('failed');
    expect(defines(material)[NHA_DEFINE]).toBe(false);
    const plugin = material.pluginManager?.getPlugin(WINDOW_PLUGIN_NAME) as WindowPlugin;
    expect(plugin.isReadyForSubMesh()).toBe(true);
    scene.dispose();
  });

  test('non-facade materials ignore the relief', () => {
    const { scene, atlas, material } = setup('road');
    setAtlasRelief(scene, atlas, nhaTexture(scene));
    expect(defines(material)[NHA_DEFINE]).toBe(false);
    scene.dispose();
  });

  test('shader: glass from height, relief AO and normal behind the defines', () => {
    const scene = new Scene(new NullEngine());
    const material = new StandardMaterial('kit_atlas', scene);
    const window = new WindowPlugin(material).getCustomCode('fragment')!;
    expect(window.CUSTOM_FRAGMENT_DEFINITIONS).toContain('uniform sampler2D bellNha');
    expect(window.CUSTOM_FRAGMENT_UPDATE_DIFFUSE).toContain('bellNhaT.b');
    expect(window.CUSTOM_FRAGMENT_UPDATE_DIFFUSE).toContain(
      (WINDOW_GLASS_HEIGHT + 0.04).toFixed(2),
    );
    expect(window.CUSTOM_FRAGMENT_BEFORE_FOG).toContain('bellWinRoom(vPositionW, wv, wn, wbay');
    const facade = new FacadePlugin(material).getCustomCode('fragment')!;
    expect(facade.CUSTOM_FRAGMENT_UPDATE_DIFFUSE).toContain('bellNhaT.a');
    expect(facade.CUSTOM_FRAGMENT_BEFORE_LIGHTS).toContain('normalW = normalize(');
    expect(facade.CUSTOM_FRAGMENT_BEFORE_LIGHTS).toContain(NHA_DEFINE);
    expect(FACADE_DEFINE).toBe('BELL_FACADE_LOOK');
    expect(FACADE_PLUGIN_NAME).toBe('BellFacade');
    scene.dispose();
  });

  test('sharing a facade atlas requests its -nha file once; a 404 leaves the plain look', async () => {
    const { scene, atlas, material } = setup();
    const requested: string[] = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (input: unknown) => {
      requested.push(String(input));
      return new Response('nope', { status: 404 });
    }) as typeof fetch;
    try {
      await atlasUrlResolver('https://h/okhtyrka/t/a.glb')(ATLAS);
      shareAtlasTextures(scene, [material]);
      shareAtlasTextures(scene, [material]);
      expect(getAtlasRelief(atlas)?.state).toBe('loading');
      const plugin = material.pluginManager?.getPlugin(WINDOW_PLUGIN_NAME) as WindowPlugin;
      expect(plugin.isReadyForSubMesh()).toBe(false);
      for (let i = 0; i < 20 && getAtlasRelief(atlas)?.state === 'loading'; i++) {
        await new Promise(resolve => setTimeout(resolve, 5));
      }
      expect(getAtlasRelief(atlas)?.state).toBe('failed');
      expect(requested.filter(u => u.endsWith('-nha.webp'))).toEqual([
        'https://h/okhtyrka/t/atlases/0e718a4df460350d-nha.webp',
      ]);
    } finally {
      globalThis.fetch = realFetch;
    }
    scene.dispose();
  });
});
