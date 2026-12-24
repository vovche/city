// One square of ripples that repeats: red and green = slope along x and z, blue = height. A sum of
// waves with whole periods, baked once on the GPU.
import { WIND_DIRECTION } from '../wind-glsl';
import { runFullscreen } from '../gl-program';

const SIZE = 512;
const WAVES = 56;
const ANISOTROPY = 8;

const [windX, windZ] = WIND_DIRECTION;

const BAKE = `#version 300 es
precision highp float;
out vec4 colour;
float random(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
void main() {
  vec2 p = gl_FragCoord.xy / ${SIZE}.0;
  vec2 slope = vec2(0.0);
  float height = 0.0;
  for (int i = 0; i < ${WAVES}; i++) {
    float n = float(i);
    // Long waves first; most of them run with the wind, some cross it.
    float periods = 2.0 + 26.0 * pow(n / ${WAVES}.0, 1.6);
    float turn = (random(n + 1.0) + random(n + 71.0) - 1.0) * 1.9;
    vec2 way = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * vec2(${windX}, ${windZ});
    vec2 wave = floor(way * periods + 0.5);
    float phase = 6.2831853 * (dot(wave, p) + random(n + 131.0));
    float steep = 0.24 * pow(periods, -0.12);
    // Crests are sharper than troughs.
    slope += normalize(wave) * steep * (cos(phase) - 0.35 * sin(2.0 * phase));
    height += steep / length(wave) * sin(phase);
  }
  colour = vec4(clamp(slope * 0.32 + 0.5, 0.0, 1.0), clamp(height * 0.9 + 0.5, 0.0, 1.0), 1.0);
}`;

export function bakeRipples(gl: WebGL2RenderingContext): WebGLTexture {
  const map = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, map);
  gl.texStorage2D(gl.TEXTURE_2D, Math.log2(SIZE) + 1, gl.RGBA8, SIZE, SIZE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
  if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, ANISOTROPY);
  runFullscreen(gl, BAKE, { target: map, width: SIZE, height: SIZE }, () => {});
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, map);
  gl.generateMipmap(gl.TEXTURE_2D);
  return map;
}
