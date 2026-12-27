// Prints of soles on soft ground: one mesh with a fixed number of them, the oldest gives way. They
// darken the picture under them, so they are right in the sun, in the shade and at night, and fade
// in the shader: a buffer is written only when a foot comes down.
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Constants } from '@babylonjs/core/Engines/constants';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import type { PrintKind, Sole } from '../drive/footprints';

const CORNERS = 4;
const LIFT_M = 0.012;
/** Of an adult's shoe; the quad is a little larger than the sole. */
const HALF_LENGTH_M = 0.17;
const HALF_WIDTH_M = 0.075;
const SEEN_FROM_M = 25;
const SEEN_TO_M = 40;

/** What is left of the light in the print. */
const TINT: Record<PrintKind, readonly [number, number, number]> = {
  snow: [0.6, 0.67, 0.79],
  soil: [0.66, 0.62, 0.58],
  mud: [0.42, 0.39, 0.36],
};

const VERTEX = /* glsl */ `precision highp float;
attribute vec3 position;
attribute vec2 uv;
attribute vec4 color;
attribute vec2 uv2;
uniform mat4 viewProjection;
uniform vec3 eye;
uniform float time;
varying vec2 vAt;
varying vec3 vTint;
varying float vLeft;
void main() {
  vAt = uv;
  vTint = color.rgb;
  float age = (time - uv2.x) / max(uv2.y, 1e-3);
  vLeft = (1.0 - smoothstep(0.5, 1.0, age)) *
    (1.0 - smoothstep(${SEEN_FROM_M}.0, ${SEEN_TO_M}.0, distance(position, eye)));
  gl_Position = vLeft > 0.0 ? viewProjection * vec4(position, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;
/** at.x: outwards from the other foot, at.y: from the heel to the toes, both −1 … 1. */
const FRAGMENT = /* glsl */ `precision highp float;
varying vec2 vAt;
varying vec3 vTint;
varying float vLeft;
float oval(vec2 at, vec2 middle, vec2 size) {
  return length((at - middle) / size) - 1.0;
}
void main() {
  float ball = oval(vAt, vec2(0.0, 0.3), vec2(0.86, 0.66));
  float heel = oval(vAt, vec2(0.0, -0.54), vec2(0.72, 0.42));
  float waist = max(abs(vAt.x - 0.05) - 0.62, abs(vAt.y + 0.2) - 0.36);
  float edge = min(min(ball, heel), waist);
  float pressed = 1.0 - smoothstep(-0.12, 0.1, edge);
  // Ribs of the sole, and the wall of the hollow is darker than its floor.
  float ribs = 0.86 + 0.14 * smoothstep(-0.2, 0.2, sin(vAt.y * 34.0));
  float wall = smoothstep(-0.34, -0.06, edge);
  vec3 left = vTint * ribs * (1.0 - 0.22 * wall);
  gl_FragColor = vec4(mix(vec3(1.0), left, pressed * vLeft), 1.0);
}`;

export interface FootprintMarks {
  readonly mesh: Mesh;
  /** `side`: 1 for the right foot, −1 for the left; `size`: 1 for an adult. */
  add(
    sole: Sole,
    side: 1 | -1,
    size: number,
    kind: PrintKind,
    lifeS: number,
    heightAt: (x: number, z: number) => number,
  ): void;
  update(dt: number): void;
  clear(): void;
  dispose(): void;
}

export function createFootprintMarks(scene: Scene, most: number): FootprintMarks {
  const mesh = new Mesh('footprints', scene);
  const positions = new Float32Array(most * CORNERS * 3);
  const uvs = new Float32Array(most * CORNERS * 2);
  const tints = new Float32Array(most * CORNERS * 4);
  /** When it was made and how long it lasts, s. */
  const times = new Float32Array(most * CORNERS * 2);
  const indices: number[] = [];
  for (let i = 0; i < most; i++) {
    const v = i * CORNERS;
    indices.push(v, v + 1, v + 2, v, v + 2, v + 3);
  }
  Object.assign(new VertexData(), {
    positions,
    uvs,
    colors: tints,
    uvs2: times,
    indices,
  }).applyToMesh(mesh, true);
  const material = new ShaderMaterial(
    'footprints',
    scene,
    { vertexSource: VERTEX, fragmentSource: FRAGMENT },
    {
      attributes: ['position', 'uv', 'color', 'uv2'],
      uniforms: ['viewProjection', 'eye', 'time'],
      needAlphaBlending: true,
    },
  );
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.alphaMode = Constants.ALPHA_MULTIPLY;
  material.zOffset = -4;
  mesh.material = material;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.doNotSyncBoundingInfo = true;
  mesh.setEnabled(false);
  let next = 0;
  let time = 0;
  let lastsUntil = 0;

  return {
    mesh,
    add(sole, side, size, kind, lifeS, heightAt) {
      const sin = Math.sin(sole.yaw);
      const cos = Math.cos(sole.yaw);
      for (let corner = 0; corner < CORNERS; corner++) {
        const across = corner === 1 || corner === 2 ? 1 : -1;
        const along = corner >= 2 ? 1 : -1;
        const right = across * HALF_WIDTH_M * size;
        const ahead = along * HALF_LENGTH_M * size;
        const x = sole.x + cos * right - sin * ahead;
        const z = sole.z - sin * right - cos * ahead;
        const v = next * CORNERS + corner;
        positions.set([x, heightAt(x, z) + LIFT_M, z], v * 3);
        uvs.set([across * side, along], v * 2);
        tints.set([...TINT[kind], 1], v * 4);
        times.set([time, lifeS], v * 2);
      }
      next = (next + 1) % most;
      lastsUntil = Math.max(lastsUntil, time + lifeS);
      mesh.updateVerticesData(VertexBuffer.PositionKind, positions);
      mesh.updateVerticesData(VertexBuffer.UVKind, uvs);
      mesh.updateVerticesData(VertexBuffer.ColorKind, tints);
      mesh.updateVerticesData(VertexBuffer.UV2Kind, times);
      mesh.setEnabled(true);
    },
    update(dt) {
      time += dt;
      if (!mesh.isEnabled()) return;
      if (time >= lastsUntil) return mesh.setEnabled(false);
      material.setFloat('time', time);
      const eye = scene.activeCamera?.globalPosition;
      if (eye) material.setVector3('eye', eye);
    },
    clear() {
      times.fill(0);
      lastsUntil = 0;
      mesh.updateVerticesData(VertexBuffer.UV2Kind, times);
      mesh.setEnabled(false);
    },
    dispose() {
      mesh.dispose();
      material.dispose();
    },
  };
}
