// The shining heads of the street lamps: one soft camera-facing spot per lamp, all in one draw.
import { Constants } from '@babylonjs/core/Engines/constants';
import { Effect } from '@babylonjs/core/Materials/effect';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { Scene } from '@babylonjs/core/scene';
import type { LampSite } from './lamp-sites';

const NAME = 'lampGlow';
/** Radius of the halo, m. */
const RADIUS_M = 1.7;
/** Far lamps keep at least this size, share of the picture height, so a street reads as a chain. */
const MIN_SIZE = 0.0045;
/** Distance over which the haze takes the lamps, m. */
const HAZE_M = 1500;

Effect.ShadersStore[`${NAME}VertexShader`] = /* glsl */ `
precision highp float;
attribute vec3 position;
attribute vec4 world0;
attribute vec4 world1;
attribute vec4 world2;
attribute vec4 world3;
uniform mat4 view;
uniform mat4 projection;
varying vec2 vSpot;
varying float vHaze;
void main() {
  vec4 at = view * vec4(world3.xyz, 1.0);
  float dist = max(-at.z, 0.1);
  float size = max(${RADIUS_M}, dist * ${MIN_SIZE} * 2.0 / projection[1][1]);
  // Drawn a little nearer than the lamp, or its own head would cut the spot in half.
  at.xyz *= 1.0 - min(0.6 / dist, 0.5);
  at.xy += position.xy * size;
  gl_Position = projection * at;
  vSpot = position.xy;
  vHaze = exp(-dist / ${HAZE_M.toFixed(1)});
}`;
Effect.ShadersStore[`${NAME}FragmentShader`] = /* glsl */ `
precision highp float;
varying vec2 vSpot;
varying float vHaze;
void main() {
  float r = dot(vSpot, vSpot);
  float halo = max(1.0 - r, 0.0);
  float core = max(1.0 - r * 26.0, 0.0);
  vec3 light = vec3(1.0, 0.66, 0.3) * halo * halo * halo * 0.42 + vec3(1.0, 0.92, 0.72) * core;
  gl_FragColor = vec4(light * vHaze, 1.0);
}`;

export interface LampGlow {
  show(sites: readonly LampSite[]): void;
  dispose(): void;
}

export function createLampGlow(scene: Scene): LampGlow {
  const material = new ShaderMaterial(NAME, scene, NAME, {
    attributes: ['position'],
    uniforms: ['view', 'projection'],
    needAlphaBlending: true,
  });
  material.alphaMode = Constants.ALPHA_ONEONE;
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  const mesh = new Mesh('lamp-glow', scene);
  const quad = new VertexData();
  quad.positions = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0];
  quad.indices = [0, 1, 2, 0, 2, 3];
  quad.applyToMesh(mesh);
  mesh.material = material;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  // The layer switches show and hide it with the lamp posts.
  mesh.metadata = { cityLayer: 'props' };
  mesh.setEnabled(false);
  return {
    show(sites) {
      const matrices = new Float32Array(sites.length * 16);
      sites.forEach(({ x, y, z }, i) => {
        const at = i * 16;
        matrices[at] = matrices[at + 5] = matrices[at + 10] = matrices[at + 15] = 1;
        matrices.set([x, y, z], at + 12);
      });
      mesh.thinInstanceSetBuffer('matrix', sites.length ? matrices : null, 16, true);
      mesh.setEnabled(sites.length > 0);
    },
    dispose: () => mesh.dispose(false, true),
  };
}
