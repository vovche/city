import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Scene } from '@babylonjs/core/scene';
import { BuildingMaskPlugin, BUILDING_MASK_MAX } from '../../src/render/building-mask';
import { CitySkyPlugin } from '../../src/render/city-sky';
import { CityViewPlugin } from '../../src/render/city-view-plugin';
import { ViewClipPlugin } from '../../src/render/view-clip';
import { WaterPlugin } from '../../src/render/water-plugin';

test('city fragment shaders also declare their uniforms without uniform buffers', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    for (const Plugin of [
      CitySkyPlugin,
      WaterPlugin,
      BuildingMaskPlugin,
      CityViewPlugin,
      ViewClipPlugin,
    ]) {
      const material = new StandardMaterial(Plugin.name, scene);
      const { ubo, fragment } = new Plugin(material).getUniforms();
      for (const { name } of ubo) {
        const extent = name === 'bellMaskQuads' ? `[${BUILDING_MASK_MAX * 2}]` : '';
        expect(fragment).toContain(`uniform vec4 ${name}${extent};`);
      }
    }
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
