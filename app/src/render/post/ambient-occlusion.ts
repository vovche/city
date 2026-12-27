// Soft contact shade where things meet: under eaves, balconies and cars, along walls and kerbs.
// Eight rays per half-resolution pixel. Average one full tile of rotations,
// reducing each neighbour's contribution as its depth diverges.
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

export const AO_FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vUV;
${DEPTH_GLSL}
void main() {
  // At half resolution vUV falls exactly between depth pixels. A rounded
  // lookup can jump to the neighbouring column, striping entire walls.
  // Reconstruct every point on the same ray as its nearest depth sample.
  vec2 grid = vec2(textureSize(depthSampler, 0));
  vec2 texel = 1.0 / grid;
  vec2 centre = (floor(gl_FragCoord.xy) * 2.0 + 0.5) * texel;
  float dist = zpDistance(centre);
  if (dist > ${FADE_FAR_M.toFixed(1)}) { gl_FragColor = vec4(1.0, dist, 0.0, 1.0); return; }
  vec3 p = zpViewPoint(centre, dist);
  // Of the two neighbours on each side the nearer in depth lies on the same surface.
  vec2 ex = vec2(2.0 * texel.x, 0.0);
  vec2 ey = vec2(0.0, 2.0 * texel.y);
  float l = zpDistance(centre - ex);
  float r = zpDistance(centre + ex);
  float b = zpDistance(centre - ey);
  float t = zpDistance(centre + ey);
  vec3 dx = abs(l - dist) < abs(r - dist) ? p - zpViewPoint(centre - ex, l) : zpViewPoint(centre + ex, r) - p;
  vec3 dy = abs(b - dist) < abs(t - dist) ? p - zpViewPoint(centre - ey, b) : zpViewPoint(centre + ey, t) - p;
  vec3 n = normalize(cross(dx, dy));
  vec2 reach = min(${RADIUS_M.toFixed(2)} * 0.5 * zpLens.xy / dist, vec2(0.16));
  vec2 cell = mod(floor(gl_FragCoord.xy), 4.0);
  // Four quarter turns in each row. Stepping by seven changes the
  // starting quadrant and visits all four remainders modulo four.
  float turn = fract((cell.x * 4.0 + cell.y * 7.0) / 16.0);
  float bias = 0.02 + 0.0016 * dist;
  // A lone leaf or wire against the sky has no surface around it to be shaded by.
  float step = max(min(abs(l - dist), abs(r - dist)), min(abs(b - dist), abs(t - dist)));
  float solid = 1.0 - smoothstep(0.02, 0.06, step / dist);
  float shade = 0.0;
  for (int i = 0; i < ${SAMPLES}; i++) {
    float a = (float(i) + 0.3 + 0.6 * fract(turn * 5.0)) / ${SAMPLES.toFixed(1)};
    float angle = 6.28318 * (turn + float(i) * 0.381966);
    vec2 uv = centre + vec2(cos(angle), sin(angle)) * reach * a;
    uv = (clamp(floor(uv * grid), vec2(0.0), grid - 1.0) + 0.5) * texel;
    vec3 v = zpViewPoint(uv, zpDistance(uv)) - p;
    float vv = dot(v, v);
    float near = max(1.0 - vv * ${(1 / RADIUS_M ** 2).toFixed(4)}, 0.0);
    shade += near * near * max(dot(v, n) - bias, 0.0) / (vv + 0.04) * ${(RADIUS_M / 2).toFixed(3)};
  }
  float open = max(1.0 - solid * shade * ${(STRENGTH / SAMPLES).toFixed(4)}, ${DARKEST.toFixed(2)});
  float fade = smoothstep(${FADE_NEAR_M.toFixed(1)}, ${FADE_FAR_M.toFixed(1)}, dist);
  gl_FragColor = vec4(mix(open, 1.0, fade), dist, 0.0, 1.0);
}`;

// On pages each bilinear lookup is exactly between four texel centres.
// The two pairs (-2, -1) and (0, 1) cover each rotation just once per axis.
// This moves the box centre back half a texel. See contactShade for the inverse.
export const blurFragment = (compact: boolean) => /* glsl */ `
precision highp float;
varying vec2 vUV;
uniform sampler2D aoSampler;
uniform vec2 zpTexel;
void main() {
  vec2 centre = textureLod(aoSampler, vUV, 0.0).rg;
  float weight = ${compact ? '0.0' : '1.0'};
  float sum = centre.r * weight;
  float sharp = 6.0 / (0.12 + centre.g * 0.03);
  const int count = ${compact ? 2 : 4};
  for (int y = 0; y < count; y++) for (int x = 0; x < count; x++) {
    vec2 offset = vec2(float(x), float(y)) * ${compact ? '2.0' : '1.0'} - 1.5;
    vec2 s = textureLod(aoSampler, vUV + offset * zpTexel, 0.0).rg;
    float w = max(1.0 - abs(s.g - centre.g) * sharp * 0.16, 0.0);
    sum += s.r * w;
    weight += w;
  }
  // At a thin silhouette all four neighbours can belong to another
  // surface. Fill in the missing weight with this pixel's own shade.
  float keep = max(0.0, 1.0 - weight);
  gl_FragColor = vec4((sum + keep * centre.r) / (weight + keep), centre.g, 0.0, 1.0);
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
  compact = false,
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
  const shade = createPass(engine, renderer, 'zpAo', AO_FRAGMENT, ['zpLens'], ['depthSampler']);
  const blur = createPass(
    engine,
    renderer,
    'zpAoBlur',
    blurFragment(compact),
    ['zpTexel'],
    ['aoSampler'],
  );
  return {
    ready: () => shade.ready() && blur.ready(),
    render(depth, lens) {
      shade.draw(raw, effect => {
        effect._bindTexture('depthSampler', depth);
        effect.setFloat4('zpLens', lens[0]!, lens[1]!, lens[2]!, lens[3]!);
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
