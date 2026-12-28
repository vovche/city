import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Scene } from '@babylonjs/core/scene';
import {
  reflectionLod,
  registerWebGL1Footprint,
  webGL1Derivatives,
} from '../../src/render/webgl1-fragment';

function context(version: number | undefined, extensions: boolean) {
  const engine = new NullEngine();
  Object.defineProperty(engine, 'webGLVersion', { value: version });
  Object.assign(engine.getCaps(), { standardDerivatives: extensions, textureLOD: extensions });
  registerWebGL1Footprint(engine);
  const scene = new Scene(engine);
  const surface = new StandardMaterial('paint', scene);
  const leaves = new PBRMaterial('leaves', scene);
  const fragment = (material: StandardMaterial | PBRMaterial) =>
    material.pluginManager?.getPlugin('WebGL1Footprint')?.getCustomCode('fragment');
  return { engine, surface, leaves, fragment };
}

test('WebGL 1 requests the two fragment extensions when available', () => {
  const { engine, surface, leaves, fragment } = context(1, true);
  try {
    expect(webGL1Derivatives(engine)).toContain('#extension GL_OES_standard_derivatives : enable');
    for (const material of [surface, leaves])
      expect(fragment(material)?.CUSTOM_FRAGMENT_EXTENSION).toBe(webGL1Derivatives(engine));
    expect(reflectionLod(surface).CUSTOM_FRAGMENT_EXTENSION).toContain(
      '#extension GL_EXT_shader_texture_lod : enable',
    );
  } finally {
    engine.dispose();
  }
});

test('WebGL 1 without fragment extensions uses a fixed footprint and a mip bias', () => {
  const { engine, surface, leaves, fragment } = context(1, false);
  try {
    for (const material of [surface, leaves]) {
      const code = fragment(material)!;
      expect(code.CUSTOM_FRAGMENT_EXTENSION).toContain('#define fwidth(');
      expect(code.CUSTOM_FRAGMENT_EXTENSION).not.toContain('#extension');
      for (const name of ['dFdx', 'dFdy'])
        expect(code.CUSTOM_FRAGMENT_DEFINITIONS).toContain('#define ' + name + '(');
    }
    expect(reflectionLod(surface).CUSTOM_FRAGMENT_EXTENSION).toContain('texture2D(image, uv, lod)');
  } finally {
    engine.dispose();
  }
});

test('other graphics backends keep their original shader inputs', () => {
  for (const version of [2, undefined]) {
    const { engine, surface, leaves, fragment } = context(version, true);
    try {
      expect(webGL1Derivatives(engine)).toBe('');
      expect(fragment(surface)).toBeUndefined();
      expect(fragment(leaves)).toBeUndefined();
      expect(reflectionLod(surface)).toEqual({});
    } finally {
      engine.dispose();
    }
  }
});
