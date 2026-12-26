// The sky behind everything: one triangle at the far end of the depth range.
import { FRAME_GLSL } from '../../light/frame-block';
import { NOISE_GLSL, SKY_GLSL } from '../../light/light-glsl';
import { SKY_LIGHTS_GLSL, SKY_PICTURE_GLSL } from '../../light/sky-glsl';

export const SKY_VERTEX = `#version 300 es
precision highp float;
uniform mat4 uFromClip;
out vec3 vDirection;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  vec4 far = uFromClip * vec4(p, 1.0, 1.0);
  vDirection = far.xyz / far.w;
  gl_Position = vec4(p, 1.0, 1.0);
}`;

export const SKY_FRAGMENT = `#version 300 es
precision highp float;
in vec3 vDirection;
out vec4 colour;
uniform mediump sampler2D uSkyMap;
uniform mediump sampler2D uStarMap;
${FRAME_GLSL}
${SKY_GLSL}
${NOISE_GLSL}
${SKY_PICTURE_GLSL}
${SKY_LIGHTS_GLSL}
void main() {
  vec3 d = normalize(vDirection);
  vec3 light = withLights(skyDome(d, 0.0), d);
  colour = vec4(display(light), 1.0);
  // The last bit is thrown like a dice: smooth skies show no steps.
  colour.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
}`;
