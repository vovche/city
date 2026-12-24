// Soft contact shade where things meet: under eaves, balconies and cars, along walls and kerbs.
// Half resolution; eight taps per pixel rotated in a 4x4 pattern, then a 4x4 box over the same
// pattern that never mixes near and far, so neither grain nor halos are left.
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { Constants } from '@babylonjs/core/Engines/constants';
import type { EffectRenderer } from '@babylonjs/core/Materials/effectRenderer';
import type { InternalTexture } from '@babylonjs/core/Materials/Textures/internalTexture';
import { createPass, createPassTarget, DEPTH_GLSL, type PassTarget } from './pass';

/** Reach of the shade in the world, m. */
const RADIUS_M = 1.3;
/** Shade fades out between these distances from the camera, m. */
const FADE_NEAR_M = 55;
const FADE_FAR_M = 130;
const SAMPLES = 8;
const STRENGTH = 2.6;
/** Light left in the deepest corner. */
const DARKEST = 0.3;

const AO_FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vUV;
${DEPTH_GLSL}
uniform vec2 zpTexel;
void main() {
  float dist = zpDistance(vUV);
  if (dist > ${FADE_FAR_M.toFixed(1)}) { gl_FragColor = vec4(1.0, dist, 0.0, 1.0); return; }
  vec3 p = zpViewPoint(vUV, dist);
  // Of the two neighbours on each side the nearer in depth lies on the same surface.
  vec2 ex = vec2(zpTexel.x, 0.0);
  vec2 ey = vec2(0.0, zpTexel.y);
  float l = zpDistance(vUV - ex);
  float r = zpDistance(vUV + ex);
  float b = zpDistance(vUV - ey);
  float t = zpDistance(vUV + ey);
  vec3 dx = abs(l - dist) < abs(r - dist) ? p - zpViewPoint(vUV - ex, l) : zpViewPoint(vUV + ex, r) - p;
  vec3 dy = abs(b - dist) < abs(t - dist) ? p - zpViewPoint(vUV - ey, b) : zpViewPoint(vUV + ey, t) - p;
  vec3 n = normalize(cross(dx, dy));
  vec2 reach = min(${RADIUS_M.toFixed(2)} * 0.5 * zpLens.xy / dist, vec2(0.16));
  vec2 cell = mod(floor(gl_FragCoord.xy), 4.0);
  float turn = (cell.x * 4.0 + mod(cell.y * 7.0 + cell.x * 2.0, 16.0)) / 16.0;
  float bias = 0.02 + 0.0016 * dist;
  // A lone leaf or wire against the sky has no surface around it to be shaded by.
  float step = max(min(abs(l - dist), abs(r - dist)), min(abs(b - dist), abs(t - dist)));
  float solid = 1.0 - smoothstep(0.02, 0.06, step / dist);
  float shade = 0.0;
  for (int i = 0; i < ${SAMPLES}; i++) {
    float a = (float(i) + 0.3 + 0.6 * fract(turn * 5.0)) / ${SAMPLES.toFixed(1)};
    float angle = 6.28318 * (turn + float(i) * 0.381966);
    vec2 uv = vUV + vec2(cos(angle), sin(angle)) * reach * a;
    vec3 v = zpViewPoint(uv, zpDistance(uv)) - p;
    float vv = dot(v, v);
    float near = max(1.0 - vv * ${(1 / RADIUS_M ** 2).toFixed(4)}, 0.0);
    shade += near * near * max(dot(v, n) - bias, 0.0) / (vv + 0.04) * ${(RADIUS_M / 2).toFixed(3)};
  }
  float open = max(1.0 - solid * shade * ${(STRENGTH / SAMPLES).toFixed(4)}, ${DARKEST.toFixed(2)});
  float fade = smoothstep(${FADE_NEAR_M.toFixed(1)}, ${FADE_FAR_M.toFixed(1)}, dist);
  gl_FragColor = vec4(mix(open, 1.0, fade), dist, 0.0, 1.0);
}`;

const BLUR_FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vUV;
uniform sampler2D aoSampler;
uniform vec2 zpTexel;
void main() {
  vec2 centre = textureLod(aoSampler, vUV, 0.0).rg;
  float sum = centre.r;
  float weight = 1.0;
  float sharp = 6.0 / (0.12 + centre.g * 0.03);
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) {
    vec2 s = textureLod(aoSampler, vUV + (vec2(float(x), float(y)) - 1.5) * zpTexel, 0.0).rg;
    float w = max(1.0 - abs(s.g - centre.g) * sharp * 0.16, 0.0);
    sum += s.r * w;
    weight += w;
  }
  gl_FragColor = vec4(sum / weight, centre.g, 0.0, 1.0);
}`;

export interface AmbientOcclusion {
  ready(): boolean;
  /** Returns shade (r, 1 = open) and distance in metres (g) at half the size of `depth`. */
  render(depth: InternalTexture, lens: readonly number[]): PassTarget;
  dispose(): void;
}

export function createAmbientOcclusion(
  engine: AbstractEngine,
  renderer: EffectRenderer,
  width: number,
  height: number,
): AmbientOcclusion {
  const target = (): PassTarget =>
    createPassTarget(
      engine,
      width / 2,
      height / 2,
      Constants.TEXTUREFORMAT_RG,
      Constants.TEXTURETYPE_HALF_FLOAT,
    );
  const raw = target();
  const smooth = target();
  const shade = createPass(
    engine,
    renderer,
    'zpAo',
    AO_FRAGMENT,
    ['zpLens', 'zpTexel'],
    ['depthSampler'],
  );
  const blur = createPass(engine, renderer, 'zpAoBlur', BLUR_FRAGMENT, ['zpTexel'], ['aoSampler']);
  return {
    ready: () => shade.ready() && blur.ready(),
    render(depth, lens) {
      shade.draw(raw, effect => {
        effect._bindTexture('depthSampler', depth);
        effect.setFloat4('zpLens', lens[0]!, lens[1]!, lens[2]!, lens[3]!);
        effect.setFloat2('zpTexel', 1 / raw.width, 1 / raw.height);
      });
      blur.draw(smooth, effect => {
        effect._bindTexture('aoSampler', raw.texture);
        effect.setFloat2('zpTexel', 1 / raw.width, 1 / raw.height);
      });
      return smooth;
    },
    dispose() {
      raw.wrapper.dispose();
      smooth.wrapper.dispose();
      shade.dispose();
      blur.dispose();
    },
  };
}
