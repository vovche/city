// Potholes and puddles round the player, drawn where drive/potholes.ts says the wheels find them.
// One mesh, rebuilt when the player has moved on.
import { Constants } from '@babylonjs/core/Engines/constants';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { SPOT_CELL_M, spotInCell } from '../drive/potholes';
import type { SurfaceIndex } from '../drive/surface-index';

const SEGMENTS = 12;
const LIFT_M = 0.03;
const REBUILD_M = 8;
/** Tiles arrive late: look again this often, s. */
const REBUILD_S = 3;
/** Hard roads show puddles from this wetness on. */
const PUDDLES_FROM_WET = 0.3;

const VERTEX = `precision highp float;
attribute vec3 position;
attribute vec2 uv;
attribute vec2 uv2;
uniform mat4 viewProjection;
uniform vec3 eye;
varying vec2 vAt;
varying float vHole;
varying float vSeen;
void main() {
  vAt = uv;
  vHole = uv2.x;
  vSeen = 1.0 - smoothstep(25.0, 45.0, distance(position.xz, eye.xz));
  gl_Position = viewProjection * vec4(position, 1.0);
}`;
const FRAGMENT = `precision mediump float;
uniform float wet;
uniform float light;
varying vec2 vAt;
varying float vHole;
varying float vSeen;
void main() {
  float angle = atan(vAt.y, vAt.x);
  float d = length(vAt) * (1.0 + 0.14 * sin(angle * 3.0) + 0.08 * sin(angle * 7.0));
  float body = 1.0 - smoothstep(0.65, 0.95, d);
  vec3 dry = vec3(0.11, 0.085, 0.06);
  vec3 water = mix(vec3(0.27, 0.31, 0.36), vec3(0.2, 0.16, 0.11), vHole * d);
  vec3 colour = mix(dry, water, wet) * light;
  float alpha = mix(0.55 * vHole, 0.85, wet) * body * vSeen;
  gl_FragColor = vec4(colour, alpha);
}`;

export interface PuddleDecals {
  update(at: { x: number; z: number } | null, dt: number, wet: number, light: number): void;
  dispose(): void;
}

export function createPuddleDecals(
  scene: Scene,
  ground: SurfaceIndex,
  reachM: number,
): PuddleDecals {
  const mesh = new Mesh('weather/puddles', scene);
  const material = new ShaderMaterial(
    'weather/puddles',
    scene,
    { vertexSource: VERTEX, fragmentSource: FRAGMENT },
    {
      attributes: ['position', 'uv', 'uv2'],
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
  const built = { x: Infinity, z: Infinity, age: 0 };
  const kindAt = (x: number, z: number) => ground.kindAt?.(x, z) ?? 'asphalt';

  const rebuild = (x: number, z: number, wet: number): boolean => {
    const positions: number[] = [];
    const uvs: number[] = [];
    const uv2s: number[] = [];
    const indices: number[] = [];
    const cells = Math.ceil(reachM / SPOT_CELL_M);
    const cx = Math.floor(x / SPOT_CELL_M);
    const cz = Math.floor(z / SPOT_CELL_M);
    for (let i = cx - cells; i <= cx + cells; i++) {
      for (let j = cz - cells; j <= cz + cells; j++) {
        const spot = spotInCell(i, j, kindAt);
        // A dry road has no puddles.
        if (!spot || (!spot.hole && wet < PUDDLES_FROM_WET)) continue;
        const base = positions.length / 3;
        for (let k = 0; k <= SEGMENTS; k++) {
          const a = (k / SEGMENTS) * Math.PI * 2;
          const u = k === SEGMENTS ? 0 : Math.cos(a);
          const v = k === SEGMENTS ? 0 : Math.sin(a);
          const px = spot.x + u * spot.radius;
          const pz = spot.z + v * spot.radius;
          const y = ground.heightAt(px, pz) ?? ground.heightAt(spot.x, spot.z) ?? 0;
          positions.push(px, y + LIFT_M, pz);
          uvs.push(u, v);
          uv2s.push(spot.hole ? 1 : 0, 0);
          if (k < SEGMENTS) indices.push(base + SEGMENTS, base + k, base + ((k + 1) % SEGMENTS));
        }
      }
    }
    if (!indices.length) return false;
    Object.assign(new VertexData(), { positions, uvs, uvs2: uv2s, indices }).applyToMesh(
      mesh,
      true,
    );
    return true;
  };

  let any = false;
  return {
    update(at, dt, wet, light) {
      if (!at) return mesh.setEnabled(false);
      built.age += dt;
      if (Math.hypot(at.x - built.x, at.z - built.z) > REBUILD_M || built.age > REBUILD_S) {
        any = rebuild(at.x, at.z, wet);
        Object.assign(built, { x: at.x, z: at.z, age: 0 });
      }
      mesh.setEnabled(any);
      if (!any) return;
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
