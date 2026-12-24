// Soft light around bright things: the sun and its glints by day, lamps and windows after dark.
// The bright part of the picture shrinks through five sizes and is added back up, which gives a
// wide smooth glow for the price of a few small passes.
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { Constants } from '@babylonjs/core/Engines/constants';
import type { EffectRenderer } from '@babylonjs/core/Materials/effectRenderer';
import type { InternalTexture } from '@babylonjs/core/Materials/Textures/internalTexture';
import { createPass, createPassTarget, type PassTarget } from './pass';

const LEVELS = 5;
/** How much of each smaller size joins the next larger one: more makes the glow wider. */
const SPREAD = 0.75;
/** Width of the soft knee under the threshold. */
const KNEE = 0.12;

/** Four bilinear taps cover 4x4 source pixels, so small highlights do not flicker. */
const BOX = /* glsl */ `
precision highp float;
varying vec2 vUV;
uniform sampler2D sourceSampler;
uniform vec4 zpStep;
vec4 box(vec2 at) {
  return (textureLod(sourceSampler, vUV + at * vec2(-1.0, -1.0), 0.0)
        + textureLod(sourceSampler, vUV + at * vec2(1.0, -1.0), 0.0)
        + textureLod(sourceSampler, vUV + at * vec2(-1.0, 1.0), 0.0)
        + textureLod(sourceSampler, vUV + at * vec2(1.0, 1.0), 0.0)) * 0.25;
}
`;

const BRIGHT_FRAGMENT = `${BOX}
void main() {
  vec3 c = box(zpStep.xy).rgb;
  float peak = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(c * smoothstep(zpStep.z - ${KNEE}, zpStep.z + ${KNEE}, peak), 1.0);
}`;
const DOWN_FRAGMENT = `${BOX}
void main() { gl_FragColor = vec4(box(zpStep.xy).rgb, 1.0); }`;
const UP_FRAGMENT = `${BOX}
void main() { gl_FragColor = vec4(box(zpStep.xy).rgb * zpStep.z, 1.0); }`;

export interface Bloom {
  ready(): boolean;
  /** `threshold` is the display brightness above which a pixel glows. */
  render(scene: InternalTexture, threshold: number): PassTarget;
  dispose(): void;
}

export function createBloom(
  engine: AbstractEngine,
  renderer: EffectRenderer,
  width: number,
  height: number,
): Bloom {
  const sizes: PassTarget[] = [];
  for (let level = 1; level <= LEVELS; level++)
    sizes.push(
      createPassTarget(
        engine,
        width / 2 ** level,
        height / 2 ** level,
        Constants.TEXTUREFORMAT_RGBA,
        Constants.TEXTURETYPE_HALF_FLOAT,
      ),
    );
  const pass = (name: string, fragment: string) =>
    createPass(engine, renderer, name, fragment, ['zpStep'], ['sourceSampler']);
  const bright = pass('zpBloomBright', BRIGHT_FRAGMENT);
  const down = pass('zpBloomDown', DOWN_FRAGMENT);
  const up = pass('zpBloomUp', UP_FRAGMENT);
  return {
    ready: () => bright.ready() && down.ready() && up.ready(),
    render(scene, threshold) {
      bright.draw(sizes[0]!, effect => {
        effect._bindTexture('sourceSampler', scene);
        effect.setFloat4('zpStep', 1 / width, 1 / height, threshold, 0);
      });
      for (let i = 1; i < sizes.length; i++) {
        const from = sizes[i - 1]!;
        down.draw(sizes[i]!, effect => {
          effect._bindTexture('sourceSampler', from.texture);
          effect.setFloat4('zpStep', 1 / from.width, 1 / from.height, 0, 0);
        });
      }
      for (let i = sizes.length - 1; i > 0; i--) {
        const from = sizes[i]!;
        up.draw(
          sizes[i - 1]!,
          effect => {
            effect._bindTexture('sourceSampler', from.texture);
            effect.setFloat4('zpStep', 0.75 / from.width, 0.75 / from.height, SPREAD, 0);
          },
          Constants.ALPHA_ONEONE,
        );
      }
      return sizes[0]!;
    },
    dispose() {
      for (const size of sizes) size.wrapper.dispose();
      bright.dispose();
      down.dispose();
      up.dispose();
    },
  };
}
