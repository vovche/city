// Potholes and puddles round the player, drawn where drive/potholes.ts says the wheels find them.
// Keep the simple Babylon material for the classic map and the editor.
import { Constants } from '@babylonjs/core/Engines/constants';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import type { RoadHoles } from '../drive/potholes';
import type { SurfaceHeightSource } from '../drive/surface-index';

import type { RoadSpots } from '../render/city/ground/road-spots';
import {
  BROKEN_EDGE,
  buildRoadSpots,
  PUDDLES_FROM_WET,
  REBUILD_M,
  REBUILD_S,
  type RoadSpotMesh,
} from './road-spots';

const VERTEX = `precision highp float;
attribute vec3 position;
attribute vec2 uv;
attribute vec3 hole;
uniform mat4 viewProjection;
uniform vec3 eye;
varying vec2 vAt;
varying float vHole;
varying float vSeen;
varying vec2 vBroken;
varying vec3 vRay;
void main() {
  vAt = uv;
  vHole = hole.x;
  vBroken = hole.yz;
  vRay = position - eye;
  vSeen = 1.0 - smoothstep(25.0, 45.0, distance(position.xz, eye.xz));
  gl_Position = viewProjection * vec4(position, 1.0);
}`;
const FRAGMENT = `precision highp float;
uniform float wet;
uniform float light;
varying vec2 vAt;
varying float vHole;
varying float vSeen;
varying vec2 vBroken;
varying vec3 vRay;
float dice(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(dice(i), dice(i + vec2(1.0, 0.0)), f.x),
    mix(dice(i + vec2(0.0, 1.0)), dice(i + vec2(1.0, 1.0)), f.x), f.y);
}
// 1 on the ragged edge of the asphalt; the hole is inside.
float edge(vec2 at, float seed) {
  float ragged = noise(at * 2.3 + seed) * 0.5 + noise(at * 6.0 + seed) * 0.22;
  return length(at) * (0.72 + ragged);
}
// A hole in the asphalt: vBroken holds its depth over its radius and its radius, vHole its shape.
vec4 broken() {
  float seed = vHole;
  vec2 at = vAt * ${BROKEN_EDGE.toFixed(2)};
  float rim = edge(at, seed);
  // Where the eye ray meets the bottom: the far wall shows and the near edge hides the floor.
  vec2 slide = vRay.xz / max(-vRay.y, 0.01) * vBroken.x;
  vec2 deep = at + slide * min(1.0, 1.1 / max(length(slide), 0.001));
  float low = edge(deep, seed);
  vec2 metres = deep * vBroken.y;
  float grit = noise(metres * 38.0) * 0.6 + noise(metres * 90.0) * 0.4;
  float shade = smoothstep(1.0, 0.45, low);
  vec3 ground = mix(vec3(0.1, 0.09, 0.08), vec3(0.3, 0.27, 0.23), grit) * mix(0.55, 1.0, shade);
  vec3 wall = mix(vec3(0.07), vec3(0.2, 0.19, 0.18), noise(at * 14.0 + seed));
  vec3 inside = mix(ground, wall, smoothstep(0.94, 1.02, low));
  vec3 water = mix(vec3(0.17, 0.18, 0.19), vec3(0.34, 0.39, 0.45), smoothstep(0.1, 0.9, noise(at + seed)));
  inside = mix(inside, water, wet * smoothstep(0.98, 0.9, rim));
  // Crumbs and a pale broken lip round the hole.
  float lip = smoothstep(0.93, 1.0, rim) * smoothstep(1.12, 1.03, rim);
  vec3 colour = mix(inside, vec3(0.42, 0.41, 0.39), smoothstep(0.95, 1.01, rim));
  float crumbs = step(0.8, noise(at * vBroken.y * 45.0 + seed)) * smoothstep(1.32, 1.0, rim);
  float cracks = smoothstep(0.035, 0.0, abs(noise(at * 3.1 + seed * 1.7) - 0.5));
  cracks *= step(1.02, rim) * smoothstep(${BROKEN_EDGE.toFixed(2)}, 1.0, length(at));
  colour = mix(colour, vec3(0.08), cracks);
  float alpha = max(smoothstep(1.02, 0.97, rim), max(lip * 0.55, crumbs * 0.6));
  return vec4(colour * light, max(alpha * smoothstep(${BROKEN_EDGE.toFixed(2)}, 1.2, length(at)), cracks * 0.7));
}
void main() {
  if (vBroken.y > 0.0) {
    gl_FragColor = broken();
    gl_FragColor.a *= vSeen;
    return;
  }
  float angle = atan(vAt.y, vAt.x);
  float d = length(vAt) * (1.0 + 0.14 * sin(angle * 3.0) + 0.08 * sin(angle * 7.0));
  float body = 1.0 - smoothstep(0.65, 0.95, d);
  vec3 dry = vec3(0.11, 0.085, 0.06);
  vec3 water = mix(vec3(0.27, 0.31, 0.36), vec3(0.2, 0.16, 0.11), vHole * d);
  vec3 colour = mix(dry, water, wet) * light;
  float alpha = mix(0.55 * vHole, 0.85, wet) * body * vSeen;
  gl_FragColor = vec4(colour, alpha);
}`;

function classicSpots(scene: Scene) {
  const mesh = new Mesh('weather/puddles', scene);
  const material = new ShaderMaterial(
    'weather/puddles',
    scene,
    { vertexSource: VERTEX, fragmentSource: FRAGMENT },
    {
      attributes: ['position', 'uv', 'hole'],
      uniforms: ['viewProjection', 'eye', 'wet', 'light'],
      needAlphaBlending: true,
    },
  );
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.alphaMode = Constants.ALPHA_COMBINE;
  material.zOffset = -4;
  mesh.material = material;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.setEnabled(false);

  return {
    replace({ positions, uvs, holes, indices }: RoadSpotMesh) {
      Object.assign(new VertexData(), { positions, uvs, indices }).applyToMesh(mesh, true);
      mesh.setVerticesData('hole', holes, true, 3);
    },
    show(visible: boolean, wet: number, light: number) {
      mesh.setEnabled(visible);
      if (!visible) return;
      material.setFloat('wet', wet);
      material.setFloat('light', light);
      const eye = scene.activeCamera?.globalPosition;
      if (eye) material.setVector3('eye', eye);
    },
    dispose() {
      mesh.dispose();
      material.dispose();
    },
  };
}

export interface PuddleDecals {
  /** `winter`: snow and frost leave only the holes of the asphalt. */
  update(
    at: { x: number; z: number } | null,
    dt: number,
    wet: number,
    light: number,
    winter: boolean,
    layer?: RoadSpots,
  ): void;
  dispose(): void;
}

export function createPuddleDecals(
  scene: Scene,
  ground: SurfaceHeightSource,
  reachM: number,
  roadHoles: () => RoadHoles | null,
): PuddleDecals {
  let classic: ReturnType<typeof classicSpots> | undefined;
  let previous: RoadSpots | undefined;
  let any = false;
  const built = { x: Infinity, z: Infinity, age: 0, winter: false, puddles: false };
  return {
    update(at, dt, wet, light, winter, layer) {
      if (layer !== previous) {
        if (previous) previous.visible = false;
        classic?.show(false, wet, light);
        previous = layer;
        built.x = Infinity;
      }
      if (!at) {
        if (layer) layer.visible = false;
        classic?.show(false, wet, light);
        return;
      }
      built.age += dt;
      const puddles = wet >= PUDDLES_FROM_WET;
      if (
        Math.hypot(at.x - built.x, at.z - built.z) > REBUILD_M ||
        built.age > REBUILD_S ||
        built.winter !== winter ||
        built.puddles !== puddles
      ) {
        const mesh = buildRoadSpots(ground, roadHoles(), reachM, at.x, at.z, wet, winter);
        any = mesh.indices.length > 0;
        if (any) (layer ?? (classic ??= classicSpots(scene))).replace(mesh);
        Object.assign(built, { x: at.x, z: at.z, age: 0, winter, puddles });
      }
      if (layer) layer.visible = any;
      else classic?.show(any, wet, light);
    },
    dispose() {
      if (previous) previous.visible = false;
      classic?.dispose();
    },
  };
}
