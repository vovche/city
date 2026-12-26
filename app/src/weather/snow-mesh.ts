// Falling snow: flakes in a box that travels with the eye, drifting as they sink. One draw call,
// moved by the vertex shader alone.
import type { Scene } from '@babylonjs/core/scene';
import { createFallMesh, type RainMesh } from './rain-mesh';

const VERTEX = `precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 viewProjection;
uniform vec3 eye;
uniform float time;
varying float vAlpha;
varying vec2 vAt;
const vec3 BOX = vec3(30.0, 16.0, 30.0);
void main() {
  float own = fract(position.x * 37.0 + position.z * 91.0);
  vec3 p = position * BOX - vec3(0.0, time * (0.8 + 0.7 * own), 0.0);
  p.x += sin(time * (0.6 + own) + own * 40.0) * 0.45 + time * 0.25;
  p.z += cos(time * (0.5 + own * 0.7) + own * 17.0) * 0.45;
  p = mod(p - eye + BOX * 0.5, BOX) - BOX * 0.5 + eye;
  vec3 away = p - eye;
  float d = length(away);
  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), away) + vec3(1e-4, 0.0, 0.0));
  vec3 up = normalize(cross(away, side));
  vAt = vec2(uv.x, uv.y * 2.0 - 1.0);
  p += (side * vAt.x + up * vAt.y) * (0.012 + 0.014 * own);
  vAlpha = smoothstep(0.6, 2.0, d) * (1.0 - smoothstep(9.0, 15.0, d));
  gl_Position = viewProjection * vec4(p, 1.0);
}`;
const FRAGMENT = `precision mediump float;
uniform float light;
varying float vAlpha;
varying vec2 vAt;
void main() {
  float round_ = 1.0 - smoothstep(0.4, 1.0, length(vAt));
  gl_FragColor = vec4(vec3(0.93, 0.95, 1.0) * max(light, 0.45), 0.85 * vAlpha * round_);
}`;

export const createSnowMesh = (scene: Scene, flakes: number): RainMesh =>
  createFallMesh(scene, flakes, 'weather/snow', VERTEX, FRAGMENT);
