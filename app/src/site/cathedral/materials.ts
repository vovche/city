// Two shaders draw the whole interior: painted surfaces with their baked light and a sheen on
// gold, and the additive light of flames and window shafts.
import { Constants } from '@babylonjs/core/Engines/constants';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';

const VERTEX = `precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
attribute vec2 uv2;
attribute vec4 color;
uniform mat4 worldViewProjection;
varying vec3 vPos;
varying vec3 vNormal;
varying vec2 vUv;
varying vec2 vExtra;
varying vec4 vColor;
void main() {
  vPos = position;
  vNormal = normal;
  vUv = uv;
  vExtra = uv2;
  vColor = color;
  gl_Position = worldViewProjection * vec4(position, 1.0);
}`;

const SURFACE = `precision highp float;
varying vec3 vPos;
varying vec3 vNormal;
varying vec2 vUv;
varying vec2 vExtra;
varying vec4 vColor;
uniform sampler2D atlas;
uniform vec3 eye;
uniform float dim;
float hash(vec3 p) {
  return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
}
float noise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y);
  float b = mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y);
  return mix(a, b, f.z);
}
void main() {
  vec4 tex = texture2D(atlas, vUv);
  if (tex.a < 0.5) discard;
  vec3 color = tex.rgb * vColor.rgb;
  if (vExtra.x < 0.5) {
    float grain = vExtra.y;
    color *= 1.0 + grain * ((noise(vPos * 1.7) - 0.5) * 0.09 + (noise(vPos * 17.0) - 0.5) * 0.07);
    float gloss = vColor.a;
    if (gloss > 0.01) {
      vec3 n = normalize(vNormal);
      vec3 ray = reflect(normalize(vPos - eye), n);
      float spark = pow(max(dot(ray, normalize(vec3(0.0, 9.0, 0.0) - vPos)), 0.0), 18.0)
        + pow(max(dot(ray, normalize(vec3(2.0, 22.0, 3.0) - vPos)), 0.0), 40.0);
      // Metal mirrors a bright room above and a dim floor below.
      float room = mix(0.45, 1.25, smoothstep(-0.5, 0.7, ray.y))
        + 0.25 * noise(ray * 5.0 + vPos * 2.0) - 0.12;
      color *= mix(1.0, room, gloss);
      color += tex.rgb * vColor.rgb * spark * gloss * 1.3 + vec3(1.0, 0.95, 0.8) * spark * gloss * 0.25;
    }
    // A gentle shoulder keeps whitewash near the windows from burning out.
    color = min(color, vec3(0.82) + (color - 0.82) * 0.35) * dim;
  }
  gl_FragColor = vec4(color, 1.0);
}`;

const LIGHT_VERTEX = `precision highp float;
attribute vec3 position;
attribute vec2 uv;
attribute vec2 uv2;
attribute vec4 color;
uniform mat4 worldViewProjection;
uniform float time;
varying vec2 vUv;
varying vec3 vColor;
void main() {
  vUv = uv;
  float phase = dot(floor(position * 9.0), vec3(1.7, 3.1, 2.3));
  float flicker = 1.0 + uv2.y * (0.11 * sin(time * 9.0 + phase) + 0.07 * sin(time * 23.0 + phase * 2.0));
  vColor = color.rgb * flicker;
  gl_Position = worldViewProjection * vec4(position, 1.0);
}`;

const LIGHT = `precision highp float;
varying vec2 vUv;
varying vec3 vColor;
uniform sampler2D atlas;
void main() {
  gl_FragColor = vec4(vColor * texture2D(atlas, vUv).a, 1.0);
}`;

export interface Materials {
  surface: ShaderMaterial;
  light: ShaderMaterial;
  update(eyeLocal: Vector3, seconds: number): void;
  dispose(): void;
}

export function createMaterials(scene: Scene, atlas: BaseTexture): Materials {
  const surface = new ShaderMaterial(
    'cathedral-surface',
    scene,
    { vertexSource: VERTEX, fragmentSource: SURFACE },
    {
      attributes: ['position', 'normal', 'uv', 'uv2', 'color'],
      uniforms: ['worldViewProjection', 'eye', 'dim'],
      samplers: ['atlas'],
    },
  );
  surface.setTexture('atlas', atlas);
  // A house that never dims its lamps leaves it so.
  surface.setFloat('dim', 1);
  surface.backFaceCulling = false;
  const light = new ShaderMaterial(
    'cathedral-light',
    scene,
    { vertexSource: LIGHT_VERTEX, fragmentSource: LIGHT },
    {
      attributes: ['position', 'uv', 'uv2', 'color'],
      uniforms: ['worldViewProjection', 'time'],
      samplers: ['atlas'],
      needAlphaBlending: true,
    },
  );
  light.setTexture('atlas', atlas);
  light.backFaceCulling = false;
  light.alphaMode = Constants.ALPHA_ADD;
  light.disableDepthWrite = true;
  return {
    surface,
    light,
    update(eyeLocal, seconds) {
      surface.setVector3('eye', eyeLocal);
      light.setFloat('time', seconds);
    },
    dispose() {
      surface.dispose();
      light.dispose();
    },
  };
}
