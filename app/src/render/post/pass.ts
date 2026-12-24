// A full-screen pass into its own small target, and the depth of the finished scene that passes read.
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { Constants } from '@babylonjs/core/Engines/constants';
import '@babylonjs/core/Engines/Extensions/engine.renderTarget';
import type { RenderTargetWrapper } from '@babylonjs/core/Engines/renderTargetWrapper';
import type { Effect } from '@babylonjs/core/Materials/effect';
import { EffectWrapper, type EffectRenderer } from '@babylonjs/core/Materials/effectRenderer';
import type { InternalTexture } from '@babylonjs/core/Materials/Textures/internalTexture';
import '@babylonjs/core/Shaders/postprocess.vertex';
import type { Matrix } from '@babylonjs/core/Maths/math.vector';

/**
 * Turns a depth buffer value into metres in front of the camera. `zpLens` is lensOf() of the
 * projection matrix; the sky reads as SKY_DISTANCE_M.
 */
export const DEPTH_GLSL = /* glsl */ `
uniform highp sampler2D depthSampler;
uniform vec4 zpLens;
float zpDistance(vec2 uv) {
  float d = textureLod(depthSampler, uv, 0.0).r;
  return d >= 0.99999 ? 60000.0 : zpLens.w / (d * 2.0 - 1.0 + zpLens.z);
}
vec3 zpViewPoint(vec2 uv, float dist) {
  return vec3((uv * 2.0 - 1.0) * dist / zpLens.xy, -dist);
}
`;

/** The four numbers of a right-handed perspective projection the shaders need. */
export function lensOf(projection: Matrix): [number, number, number, number] {
  const m = projection.m;
  return [m[0]!, m[5]!, m[10]!, m[14]!];
}

export interface PassTarget {
  wrapper: RenderTargetWrapper;
  texture: InternalTexture;
  width: number;
  height: number;
}

export function createPassTarget(
  engine: AbstractEngine,
  width: number,
  height: number,
  format: number,
  type: number,
): PassTarget {
  const size = { width: Math.max(1, Math.ceil(width)), height: Math.max(1, Math.ceil(height)) };
  const wrapper = engine.createRenderTargetTexture(size, {
    generateDepthBuffer: false,
    generateMipMaps: false,
    generateStencilBuffer: false,
    format,
    type,
    samplingMode: Constants.TEXTURE_BILINEAR_SAMPLINGMODE,
  });
  const texture = wrapper.texture!;
  engine.updateTextureWrappingMode(
    texture,
    Constants.TEXTURE_CLAMP_ADDRESSMODE,
    Constants.TEXTURE_CLAMP_ADDRESSMODE,
  );
  return { wrapper, texture, ...size };
}

export interface Pass {
  ready(): boolean;
  draw(target: PassTarget, bind: (effect: Effect) => void, alphaMode?: number): void;
  dispose(): void;
}

export function createPass(
  engine: AbstractEngine,
  renderer: EffectRenderer,
  name: string,
  fragmentShader: string,
  uniforms: string[],
  samplers: string[],
): Pass {
  const wrapper = new EffectWrapper({ engine, name, fragmentShader, uniforms, samplers });
  return {
    ready: () => wrapper.effect.isReady(),
    draw(target, bind, alphaMode = Constants.ALPHA_DISABLE) {
      renderer.saveStates();
      renderer.setViewport();
      engine.bindFramebuffer(target.wrapper);
      renderer.applyEffectWrapper(wrapper);
      engine.setAlphaMode(alphaMode);
      bind(wrapper.effect);
      renderer.draw();
      engine.setAlphaMode(Constants.ALPHA_DISABLE);
      engine.unBindFramebuffer(target.wrapper);
      renderer.restoreStates();
    },
    dispose: () => wrapper.dispose(),
  };
}
