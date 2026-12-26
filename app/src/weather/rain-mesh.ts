// Rain as one mesh of streaks in a box that travels with the eye; the vertex shader makes them
// fall, so a frame costs one draw call and no work of the processor.
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';

const VERTEX = `precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 viewProjection;
uniform vec3 eye;
uniform float time;
varying float vAlpha;
const vec3 BOX = vec3(36.0, 20.0, 36.0);
void main() {
  vec3 p = position * BOX - vec3(0.0, time * 13.0, 0.0);
  p = mod(p - eye + BOX * 0.5, BOX) - BOX * 0.5 + eye;
  vec3 away = p - eye;
  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), away) + vec3(1e-4, 0.0, 0.0));
  p += side * uv.x * 0.012 + vec3(0.0, uv.y * 0.65, 0.0);
  float d = length(away);
  vAlpha = smoothstep(1.0, 3.0, d) * (1.0 - smoothstep(10.0, 18.0, d));
  gl_Position = viewProjection * vec4(p, 1.0);
}`;
const FRAGMENT = `precision mediump float;
uniform float light;
varying float vAlpha;
void main() {
  gl_FragColor = vec4(vec3(0.72, 0.77, 0.84) * light, 0.38 * vAlpha);
}`;

export interface RainMesh {
  /** `light`: 0..1, how bright the drops are. */
  update(shown: boolean, time: number, light: number): void;
  dispose(): void;
}

export function createRainMesh(scene: Scene, drops: number): RainMesh {
  return createFallMesh(scene, drops, 'weather/rain', VERTEX, FRAGMENT);
}

/** Quads with a random place each, moved by their own vertex shader round the eye. */
export function createFallMesh(
  scene: Scene,
  drops: number,
  name: string,
  vertexSource: string,
  fragmentSource: string,
): RainMesh {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < drops; i++) {
    const seed = [Math.random(), Math.random(), Math.random()];
    for (const [u, v] of [
      [-1, 0],
      [1, 0],
      [1, 1],
      [-1, 1],
    ] as const) {
      positions.push(...seed);
      uvs.push(u, v);
    }
    const a = i * 4;
    indices.push(a, a + 1, a + 2, a, a + 2, a + 3);
  }
  const mesh = new Mesh(name, scene);
  Object.assign(new VertexData(), { positions, uvs, indices }).applyToMesh(mesh);
  const material = new ShaderMaterial(
    name,
    scene,
    { vertexSource, fragmentSource },
    {
      attributes: ['position', 'uv'],
      uniforms: ['viewProjection', 'eye', 'time', 'light'],
      needAlphaBlending: true,
    },
  );
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.alphaMode = Constants.ALPHA_COMBINE;
  const eye = new Vector3();
  material.onBindObservable.add(() => {
    eye.copyFrom(scene.activeCamera?.globalPosition ?? Vector3.ZeroReadOnly);
    material.getEffect()?.setVector3('eye', eye);
  });
  mesh.material = material;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.setEnabled(false);
  return {
    update(shown, time, light) {
      mesh.setEnabled(shown);
      if (!shown) return;
      material.setFloat('time', time % 1000);
      material.setFloat('light', light);
    },
    dispose() {
      mesh.dispose();
      material.dispose();
    },
  };
}
