// Level-crossing visuals as thin instances: one box mesh per distinct arm length and one disc
// mesh for every signal lamp, instead of one mesh per arm and per lamp (72 draw calls on the
// real Okhtyrka manifest). Arm tilt is written into the instance matrices; lamp state is the
// per-instance colour (emissive material x instance colour), so a flash is a buffer update.
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Vector4 } from '@babylonjs/core/Maths/math.vector';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { Scene } from '@babylonjs/core/scene';
import type { CrossingManifest } from './crossing-dynamics';

/** Arm lengths are grouped to this precision (m) so one mesh serves near-equal arms. */
const LENGTH_STEP = 0.01;
const ARM_WIDTH = 0.14;
const ARM_DEPTH = 0.16;
const LAMP_SEGMENTS = 12;
/** Instance colour of a lit / unlit lamp (emissive is white; matches the old 1.6 / 0.14 levels). */
const LAMP_ON = [1, 0.04, 0.03, 1] as const;
const LAMP_OFF = [0.14, 0.0056, 0.0042, 1] as const;

export interface CrossingVisuals {
  /** Tilt node of each barrier of crossing `i`; `rotation.x` is the arm angle. */
  tilts: TransformNode[][];
  /** Writes the instance matrices of crossing `i` from its tilt nodes. */
  applyArms(i: number): void;
  /** Lamps of crossing `i`: `lit` is 0 / 1 for the left / right lamp of every pair, -1 for none. */
  setLit(i: number, lit: number): void;
  meshes: Mesh[];
  dispose(): void;
}

interface ArmGroup {
  mesh: Mesh;
  matrices: Float32Array;
  count: number;
}

interface ArmSlot {
  group: ArmGroup;
  slot: number;
  tilt: TransformNode;
  half: number;
}

export function createCrossingVisuals(
  scene: Scene,
  root: TransformNode,
  manifest: CrossingManifest,
): CrossingVisuals {
  // Arms: one shared red/white stripe texture, 1 m bands set per mesh through face UVs.
  const stripe = RawTexture.CreateRGBATexture(
    new Uint8Array([210, 20, 20, 255, 245, 245, 245, 255]),
    1,
    2,
    scene,
    false,
    false,
    Texture.NEAREST_SAMPLINGMODE,
  );
  stripe.name = 'dynamic/crossing-stripe';
  stripe.wrapU = Texture.WRAP_ADDRESSMODE;
  stripe.wrapV = Texture.WRAP_ADDRESSMODE;
  const armMaterial = new StandardMaterial('dynamic/crossing-arm', scene);
  armMaterial.diffuseTexture = stripe;
  armMaterial.emissiveColor = new Color3(0.25, 0.25, 0.25);
  armMaterial.specularColor = new Color3(0.05, 0.05, 0.05);
  armMaterial.freeze();
  const lampMaterial = new StandardMaterial('dynamic/crossing-lamp', scene);
  lampMaterial.diffuseColor = new Color3(0, 0, 0);
  lampMaterial.specularColor = new Color3(0, 0, 0);
  lampMaterial.emissiveColor = new Color3(1, 1, 1);
  lampMaterial.disableLighting = true;

  // Pass 1: count arms per length to size the buffers.
  const lengths = new Map<number, ArmGroup>();
  const groupFor = (length: number): ArmGroup => {
    const key = Math.round(length / LENGTH_STEP);
    let group = lengths.get(key);
    if (!group) {
      const side = new Vector4(0, 0, 1, length);
      const end = new Vector4(0, 0, 1, 0.5);
      const mesh = MeshBuilder.CreateBox(
        `dynamic/crossing/arms${key}`,
        {
          width: ARM_WIDTH,
          depth: ARM_DEPTH,
          height: length,
          faceUV: [side, side, side, side, end, end],
        },
        scene,
      );
      group = { mesh, matrices: new Float32Array(0), count: 0 };
      lengths.set(key, group);
    }
    group.count++;
    return group;
  };
  for (const crossing of manifest.crossings) for (const b of crossing.barriers) groupFor(b.length);
  for (const group of lengths.values()) group.matrices = new Float32Array(group.count * 16);

  const slots: ArmSlot[][] = [];
  const tilts: TransformNode[][] = [];
  const fill = new Map<ArmGroup, number>();
  for (const crossing of manifest.crossings) {
    const crossingSlots: ArmSlot[] = [];
    const crossingTilts: TransformNode[] = [];
    for (const [index, barrier] of crossing.barriers.entries()) {
      const hinge = new TransformNode(`dynamic/crossing/${crossing.id}/barrier${index}`, scene);
      hinge.parent = root;
      hinge.position.set(barrier.x, barrier.y, barrier.z);
      hinge.rotation.y = barrier.angle;
      const tilt = new TransformNode(`${hinge.name}/tilt`, scene);
      tilt.parent = hinge;
      const group = groupFor(barrier.length);
      group.count--; // counted in pass 1
      const slot = fill.get(group) ?? 0;
      fill.set(group, slot + 1);
      crossingSlots.push({ group, slot, tilt, half: barrier.length / 2 });
      crossingTilts.push(tilt);
    }
    slots.push(crossingSlots);
    tilts.push(crossingTilts);
  }

  const scratch = new Matrix();
  const lift = new Matrix();
  const applyArms = (i: number): void => {
    for (const { group, slot, tilt, half } of slots[i]!) {
      // Up = along +y; lowering tilts +y into the hinge's +z (the road).
      tilt.computeWorldMatrix(true);
      Matrix.TranslationToRef(0, half, 0, lift);
      lift.multiplyToRef(tilt.getWorldMatrix(), scratch);
      scratch.copyToArray(group.matrices, slot * 16);
      group.mesh.thinInstanceBufferUpdated('matrix');
    }
  };

  // Lamps: two per signal, static matrices, one colour per lamp.
  const lamp = MeshBuilder.CreateDisc(
    'dynamic/crossing/lamps',
    { radius: manifest.lamp.radius, tessellation: LAMP_SEGMENTS, sideOrientation: Mesh.DOUBLESIDE },
    scene,
  );
  lamp.material = lampMaterial;
  let lampTotal = 0;
  for (const crossing of manifest.crossings) lampTotal += crossing.signals.length * 2;
  const lampMatrices = new Float32Array(lampTotal * 16);
  const lampColors = new Float32Array(lampTotal * 4);
  const lampFirst: number[] = [];
  let lampIndex = 0;
  const rotation = new Matrix();
  for (const crossing of manifest.crossings) {
    lampFirst.push(lampIndex);
    for (const signal of crossing.signals) {
      const nx = Math.sin(signal.angle);
      const nz = Math.cos(signal.angle);
      for (const lateral of [-1, 1]) {
        Matrix.RotationYToRef(signal.angle, rotation);
        rotation.setTranslationFromFloats(
          signal.x + nz * lateral * manifest.lamp.lateral + nx * manifest.lamp.forward,
          signal.y,
          signal.z - nx * lateral * manifest.lamp.lateral + nz * manifest.lamp.forward,
        );
        rotation.copyToArray(lampMatrices, lampIndex * 16);
        lampColors.set(LAMP_OFF, lampIndex * 4);
        lampIndex++;
      }
    }
  }
  lampFirst.push(lampIndex);
  if (lampTotal > 0) {
    lamp.thinInstanceSetBuffer('matrix', lampMatrices, 16, true);
    lamp.thinInstanceSetBuffer('color', lampColors, 4, false);
  } else {
    lamp.setEnabled(false);
  }

  const setLit = (i: number, lit: number): void => {
    for (let k = lampFirst[i]!; k < lampFirst[i + 1]!; k++) {
      lampColors.set(lit === k % 2 ? LAMP_ON : LAMP_OFF, k * 4);
    }
    lamp.thinInstanceBufferUpdated('color');
  };

  const meshes: Mesh[] = [lamp];
  for (const group of lengths.values()) {
    group.mesh.material = armMaterial;
    group.mesh.isPickable = false;
    group.mesh.alwaysSelectAsActiveMesh = true;
    group.mesh.thinInstanceSetBuffer('matrix', group.matrices, 16, false);
    meshes.push(group.mesh);
  }
  lamp.isPickable = false;
  lamp.alwaysSelectAsActiveMesh = true;
  for (let i = 0; i < slots.length; i++) applyArms(i);

  return {
    tilts,
    applyArms,
    setLit,
    meshes,
    dispose() {
      stripe.dispose();
      armMaterial.dispose();
      lampMaterial.dispose();
    },
  };
}
