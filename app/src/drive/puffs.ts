// Soft discs that grow and fade: tyre smoke, dust and the steam of a damaged car. One mesh.
import type { Material } from '@babylonjs/core/Materials/material';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { effectMaterial, effectMesh, showEffect } from './effect-mesh';

const SIDES = 8;

export interface PuffLook {
  /** 0…1 each */
  color: readonly [number, number, number];
  lifeS: number;
  /** Radius at birth and at the end, m. */
  fromM: number;
  toM: number;
  alpha: number;
  riseMps: number;
}

interface Puff {
  look: PuffLook;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  age: number;
  alpha: number;
  live: boolean;
}

export interface Puffs {
  readonly mesh: Mesh;
  readonly material: Material;
  /** `alpha` 0…1 scales the look's own. */
  emit(
    look: PuffLook,
    x: number,
    y: number,
    z: number,
    vx: number,
    vz: number,
    alpha: number,
  ): void;
  update(dt: number): void;
}

/** `count` puffs alive at once; the oldest makes room for a new one. */
export function createPuffs(scene: Scene, name: string, count: number): Puffs {
  const ring = SIDES + 1;
  const positions = new Float32Array(count * ring * 3);
  const colors = new Float32Array(count * ring * 4);
  const indices: number[] = [];
  for (let i = 0; i < count; i++)
    for (let k = 0; k < SIDES; k++)
      indices.push(i * ring, i * ring + 1 + k, i * ring + 1 + ((k + 1) % SIDES));
  const mesh = effectMesh(scene, name, count * ring, indices);
  const material = effectMaterial(scene, name, Color3.White());
  material.disableDepthWrite = true;
  mesh.material = material;
  const puffs: (Puff | null)[] = Array.from({ length: count }, () => null);
  const right = new Vector3();
  const up = new Vector3();
  const rim = Array.from({ length: SIDES }, (_, k) => {
    const angle = (2 * Math.PI * k) / SIDES;
    return [Math.cos(angle), Math.sin(angle)] as const;
  });
  let next = 0;

  const draw = (i: number, puff: Puff): void => {
    const { look } = puff;
    const t = Math.min(1, puff.age / look.lifeS);
    const size = puff.live ? look.fromM + (look.toM - look.fromM) * Math.sqrt(t) : 0;
    // The disc grows upwards from the road: cutting into it would draw a hard line.
    const y = puff.y + size;
    let p = i * ring * 3;
    positions[p++] = puff.x;
    positions[p++] = y;
    positions[p++] = puff.z;
    for (const [cos, sin] of rim) {
      positions[p++] = puff.x + (right.x * cos + up.x * sin) * size;
      positions[p++] = y + (right.y * cos + up.y * sin) * size;
      positions[p++] = puff.z + (right.z * cos + up.z * sin) * size;
    }
    const alpha = i * ring * 4 + 3;
    colors[alpha] = puff.alpha * look.alpha * (1 - t);
    for (let k = 1; k < ring; k++) colors[alpha + k * 4] = 0;
  };

  return {
    mesh,
    material,
    emit(look, x, y, z, vx, vz, alpha) {
      const at = next * ring * 4;
      for (let c = at; c < at + ring * 4; c += 4) colors.set(look.color, c);
      const puff = (puffs[next] ??= { look, x, y, z, vx, vz, alpha, age: 0, live: true });
      Object.assign(puff, { look, x, y, z, vx, vz, alpha, age: 0, live: true });
      next = (next + 1) % count;
    },
    update(dt) {
      let alive = false;
      const camera = scene.activeCamera;
      if (camera) {
        camera.getDirectionToRef(Vector3.RightReadOnly, right);
        camera.getDirectionToRef(Vector3.UpReadOnly, up);
      }
      for (let i = 0; i < count; i++) {
        const puff = puffs[i];
        if (!puff?.live) continue;
        puff.age += dt;
        puff.live = puff.age < puff.look.lifeS;
        alive ||= puff.live;
        puff.x += puff.vx * dt;
        puff.y += puff.look.riseMps * dt;
        puff.z += puff.vz * dt;
        draw(i, puff);
      }
      showEffect(mesh, alive, positions, colors);
    },
  };
}
