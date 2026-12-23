// What a drift leaves behind: rubber on the road, smoke from the rear tyres and their squeal.
// One mesh for all marks and one for all smoke, both with fixed buffers: nothing is allocated while
// driving, and both leave the scene when there is nothing to show.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import type { Scene } from '@babylonjs/core/scene';
import type { AudioEngine } from '../audio/engine';
import { noiseBurst } from '../audio/synth';
import type { DriveMotion } from './drive';

/** Rear tyre contacts of the player's car in its own axes, m. */
const TYRE_SIDE_M = 0.78;
const TYRE_BACK_M = 1.35;
const TYRES = [-1, 1] as const;

const MARKS_PER_TYRE = 180;
const MARK_HALF_WIDTH_M = 0.11;
const MARK_STEP_M = 0.4;
/** A longer gap is a teleport or a new drift: the marks do not connect across it. */
const MARK_GAP_M = 3;
const MARK_LIFT_M = 0.02;
const MARK_ALPHA = 0.55;
/** Marks this far from the car are no longer drawn, m. */
const MARKS_VISIBLE_M = 250;
/** Pulls the marks in front of the asphalt overlays, which use offsets down to −6. */
const MARK_DEPTH_OFFSET = -8;

const PUFF_SIDES = 8;
const PUFF_LIFE_S = 0.9;
const PUFF_FROM_M = 0.35;
const PUFF_TO_M = 1.7;
const PUFF_ALPHA = 0.32;
const PUFF_RISE_MPS = 0.4;
const PUFFS_PER_S = 22;

/** Sideways speed at which the tyres smoke and squeal fully, m/s. */
const FULL_SCRUB_MPS = 7;
const MIN_SCRUB = 0.15;
const SQUEAL_EVERY_S = 0.13;
const SQUEAL_GAIN = 0.16;

/** 0…1: how hard the rear tyres rub over the road. */
export function tyreScrub({ slide, travel, slipAngle }: DriveMotion): number {
  const scrub = (slide * travel * Math.abs(Math.sin(slipAngle))) / FULL_SCRUB_MPS;
  return scrub < MIN_SCRUB ? 0 : Math.min(1, scrub);
}

export interface DriftEffects {
  update(
    dt: number,
    pose: { x: number; y: number; z: number; yaw: number },
    motion: DriveMotion,
  ): void;
  /** Smoke fades and marks stay when the player leaves the car. */
  dispose(): void;
}

export interface DriftEffectsOptions {
  audio: Pick<AudioEngine, 'play'>;
  /** Rendered road under a point, or null to use the height of the car. */
  roadAt(x: number, z: number): number | null;
  /** Smoke puffs alive at once: fewer on phones. */
  puffs: number;
}

/** Unlit, vertex-coloured, see-through: the cheapest material the city has. */
function effectMaterial(scene: Scene, name: string, color: Color3): StandardMaterial {
  const material = new StandardMaterial(name, scene);
  material.disableLighting = true;
  material.emissiveColor = color;
  material.specularColor = Color3.Black();
  material.backFaceCulling = false;
  return material;
}

function effectMesh(scene: Scene, name: string, vertices: number, indices: number[]): Mesh {
  const mesh = new Mesh(name, scene);
  const data = new VertexData();
  data.positions = new Float32Array(vertices * 3);
  data.colors = new Float32Array(vertices * 4).fill(0);
  data.normals = new Float32Array(vertices * 3).map((_, i) => (i % 3 === 1 ? 1 : 0));
  data.indices = indices;
  data.applyToMesh(mesh, true);
  mesh.hasVertexAlpha = true;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.doNotSyncBoundingInfo = true;
  mesh.setEnabled(false);
  return mesh;
}

function createMarks(scene: Scene, roadAt: DriftEffectsOptions['roadAt']) {
  const quads = MARKS_PER_TYRE * TYRES.length;
  const positions = new Float32Array(quads * 12);
  const colors = new Float32Array(quads * 16);
  const indices: number[] = [];
  for (let i = 0; i < quads; i++) {
    const v = i * 4;
    indices.push(v, v + 1, v + 2, v + 2, v + 1, v + 3);
  }
  const mesh = effectMesh(scene, 'drift/marks', quads * 4, indices);
  const material = effectMaterial(scene, 'drift/marks', new Color3(0.05, 0.05, 0.055));
  material.zOffset = MARK_DEPTH_OFFSET;
  material.zOffsetUnits = MARK_DEPTH_OFFSET * 4;
  mesh.material = material;
  const tyres = TYRES.map(() => ({ x: NaN, y: 0, z: 0, alpha: 0, next: 0 }));
  let lastX = NaN;
  let lastZ = NaN;

  /** Corner pair of the band across the way from `a` to `b`. */
  const writeQuad = (
    quad: number,
    a: { x: number; y: number; z: number; alpha: number },
    b: { x: number; y: number; z: number; alpha: number },
  ): void => {
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const sx = (-(b.z - a.z) / length) * MARK_HALF_WIDTH_M;
    const sz = ((b.x - a.x) / length) * MARK_HALF_WIDTH_M;
    let p = quad * 12;
    let c = quad * 16 + 3;
    for (const end of [a, b])
      for (const side of TYRES) {
        positions[p++] = end.x + sx * side;
        positions[p++] = end.y;
        positions[p++] = end.z + sz * side;
        colors[c] = end.alpha;
        c += 4;
      }
  };

  return {
    mesh,
    material,
    /** The tyre with this index rubs over the road at (x, z); `alpha` 0 lifts it. */
    draw(tyre: number, x: number, carY: number, z: number, alpha: number): boolean {
      const last = tyres[tyre]!;
      if (alpha === 0) {
        last.x = NaN;
        return false;
      }
      const moved = Math.hypot(x - last.x, z - last.z);
      if (moved < MARK_STEP_M) return false;
      const to = { x, y: (roadAt(x, z) ?? carY) + MARK_LIFT_M, z, alpha: alpha * MARK_ALPHA };
      const connected = moved < MARK_GAP_M;
      if (connected) {
        writeQuad(tyre * MARKS_PER_TYRE + last.next, last, to);
        last.next = (last.next + 1) % MARKS_PER_TYRE;
      }
      Object.assign(last, to);
      return connected;
    },
    flush(x: number, z: number): void {
      lastX = x;
      lastZ = z;
      mesh.updateVerticesData(VertexBuffer.PositionKind, positions);
      mesh.updateVerticesData(VertexBuffer.ColorKind, colors);
    },
    show(x: number, z: number): void {
      const near = Math.hypot(x - lastX, z - lastZ) < MARKS_VISIBLE_M;
      if (mesh.isEnabled() !== near) mesh.setEnabled(near);
    },
  };
}

interface Puff {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  age: number;
  alpha: number;
}

function createSmoke(scene: Scene, count: number) {
  const ring = PUFF_SIDES + 1;
  const positions = new Float32Array(count * ring * 3);
  const colors = new Float32Array(count * ring * 4).fill(1);
  const indices: number[] = [];
  for (let i = 0; i < count; i++)
    for (let k = 0; k < PUFF_SIDES; k++)
      indices.push(i * ring, i * ring + 1 + k, i * ring + 1 + ((k + 1) % PUFF_SIDES));
  const mesh = effectMesh(scene, 'drift/smoke', count * ring, indices);
  const material = effectMaterial(scene, 'drift/smoke', new Color3(0.86, 0.87, 0.88));
  material.disableDepthWrite = true;
  mesh.material = material;
  const puffs: Puff[] = Array.from({ length: count }, () => ({
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vz: 0,
    age: PUFF_LIFE_S,
    alpha: 0,
  }));
  const right = new Vector3();
  const up = new Vector3();
  const rim = Array.from({ length: PUFF_SIDES }, (_, k) => {
    const angle = (2 * Math.PI * k) / PUFF_SIDES;
    return [Math.cos(angle), Math.sin(angle)] as const;
  });
  let next = 0;

  return {
    mesh,
    material,
    emit(x: number, y: number, z: number, vx: number, vz: number, alpha: number): void {
      Object.assign(puffs[next]!, { x, y, z, vx, vz, alpha, age: 0 });
      next = (next + 1) % count;
    },
    update(dt: number): void {
      let alive = false;
      const camera = scene.activeCamera;
      if (camera) {
        camera.getDirectionToRef(Vector3.RightReadOnly, right);
        camera.getDirectionToRef(Vector3.UpReadOnly, up);
      }
      for (let i = 0; i < count; i++) {
        const puff = puffs[i]!;
        const was = puff.age < PUFF_LIFE_S;
        puff.age += dt;
        const live = puff.age < PUFF_LIFE_S;
        if (!live && !was) continue;
        alive ||= live;
        const t = Math.min(1, puff.age / PUFF_LIFE_S);
        const size = live ? PUFF_FROM_M + (PUFF_TO_M - PUFF_FROM_M) * Math.sqrt(t) : 0;
        puff.x += puff.vx * dt;
        puff.y += PUFF_RISE_MPS * dt;
        puff.z += puff.vz * dt;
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
        colors[alpha] = puff.alpha * PUFF_ALPHA * (1 - t);
        for (let k = 1; k < ring; k++) colors[alpha + k * 4] = 0;
      }
      if (alive || mesh.isEnabled()) {
        mesh.updateVerticesData(VertexBuffer.PositionKind, positions);
        mesh.updateVerticesData(VertexBuffer.ColorKind, colors);
      }
      if (mesh.isEnabled() !== alive) mesh.setEnabled(alive);
    },
  };
}

export function createDriftEffects(scene: Scene, options: DriftEffectsOptions): DriftEffects {
  const marks = createMarks(scene, options.roadAt);
  const smoke = createSmoke(scene, options.puffs);
  // Compiled now, not in the middle of the first drift.
  for (const { mesh, material } of [marks, smoke]) material.forceCompilation(mesh);
  let owedPuffs = 0;
  let squealIn = 0;

  const squeal = (level: number): void => {
    options.audio.play({ sound: 'tyre-squeal', gain: level * SQUEAL_GAIN }, voice => {
      const pitch = 900 + 250 * level + 120 * Math.random();
      noiseBurst(voice, {
        filter: 'bandpass',
        fromHz: pitch,
        toHz: pitch * 0.9,
        q: 9,
        seconds: SQUEAL_EVERY_S * 2.2,
        gain: 1,
      });
    });
  };

  return {
    update(dt, { x, y, z, yaw }, motion) {
      const scrub = tyreScrub(motion);
      const sin = Math.sin(yaw);
      const cos = Math.cos(yaw);
      let drawn = false;
      if (scrub > 0) owedPuffs += PUFFS_PER_S * scrub * dt;
      for (let tyre = 0; tyre < TYRES.length; tyre++) {
        // Nose at −z: right = (cos, −sin), back = (sin, cos).
        const wx = x + cos * TYRES[tyre]! * TYRE_SIDE_M + sin * TYRE_BACK_M;
        const wz = z - sin * TYRES[tyre]! * TYRE_SIDE_M + cos * TYRE_BACK_M;
        if (marks.draw(tyre, wx, y, wz, scrub)) drawn = true;
        if (owedPuffs >= 1) {
          owedPuffs -= 1;
          smoke.emit(wx, y, wz, Math.random() - 0.5, Math.random() - 0.5, scrub);
        }
      }
      if (drawn) marks.flush(x, z);
      marks.show(x, z);
      smoke.update(dt);
      squealIn -= dt;
      if (scrub > 0 && squealIn <= 0) {
        squealIn = SQUEAL_EVERY_S;
        squeal(scrub);
      }
    },
    dispose() {
      for (const { mesh, material } of [marks, smoke]) {
        mesh.dispose();
        material.dispose();
      }
    },
  };
}
